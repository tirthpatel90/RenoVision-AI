// POST /api/designs/:id/generate — kick off the AI visualization job.
// Non-blocking: creates a Job (QUEUED) and returns immediately; the frontend
// polls GET /api/jobs/:id for step-by-step progress.
// The pipeline: snapshot assignments → generate structure-preserved image →
// save version + generated image → mark design GENERATED.
// Failures never corrupt design state (previous generated image is preserved).

import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ownedDesign } from "@/lib/api-helpers";
import { Errors, errorResponse } from "@/lib/errors";
import { storage } from "@/lib/storage";
import { createJob, runJob, DEFAULT_VISUALIZATION_STEPS } from "@/lib/jobs/runner";
import { generateVisualization, type VisualizationAssignmentInput } from "@/lib/ai/visualization";
import type { RegionSpatial } from "@/lib/imaging/masking";
import { rateLimit } from "@/lib/rateLimit";
import { createLogger } from "@/lib/logger";

const log = createLogger("generate");

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const design = await ownedDesign(user, id);

    const rl = rateLimit(`generate:${user.id}`, 6, 60_000);
    if (!rl.ok) throw Errors.tooMany("You're generating images very quickly. Please wait a few seconds between attempts.");

    if (design.status === "ARCHIVED") {
      throw Errors.badRequest("This design belongs to a previous photo. Please create a design for your new photo.");
    }

    // design must have at least one assignment
    const assignments = await db.designRegionAssignment.findMany({
      where: { designId: design.id },
      include: { region: true, material: true },
    });
    if (assignments.length === 0) {
      throw Errors.badRequest("Assign at least one material to a region before generating a visualization.");
    }

    // regions must exist on the project and match the current active image
    const image = await db.projectImage.findFirst({
      where: { projectId: design.projectId, kind: "ORIGINAL" },
      orderBy: { createdAt: "desc" },
    });
    if (!image) throw Errors.badRequest("This project has no photo to visualize.");

    const hasMismatchedRegions = assignments.some((a) => a.region.imageId && a.region.imageId !== image.id);
    if (hasMismatchedRegions) {
      throw Errors.badRequest("This design was created for a previous photo and cannot be visualized against the new photo.");
    }

    const jobId = await createJob({
      projectId: design.projectId,
      userId: user.id,
      type: "VISUALIZATION",
      designId: design.id,
      // Include timestamp so every user-triggered generate click creates a fresh job.
      // We only deduplicate QUEUED/PROCESSING jobs (active ones), not COMPLETED ones.
      idempotencyKey: `viz-v${design.version}-${Date.now().toString(36)}`,
      steps: DEFAULT_VISUALIZATION_STEPS,
    });

    await db.design.update({ where: { id: design.id }, data: { status: "GENERATING" } });
    await db.project.update({ where: { id: design.projectId }, data: { status: "GENERATING" } });

    // per-request closure state (no shared mutable module state — multi-user safe)
    const ctxState: {
      buffer: Buffer | null;
      regions: RegionSpatial[];
      assignments: VisualizationAssignmentInput[];
    } = {
      buffer: null,
      regions: [],
      assignments: [],
    };

    // fire-and-forget job execution (in-process worker; see jobs/runner note)
    runJob(jobId, async (ctx) => {
      await ctx.step("Analyzing your home's exterior", async () => {
        // Load all project regions (polygons) so openings and unassigned features can be protected
        const allDbRegions = await db.detectedRegion.findMany({
          where: { projectId: design.projectId },
        });
        ctxState.regions = allDbRegions.map((r) => {
          let polygon = [];
          try {
            polygon = JSON.parse(r.polygon);
          } catch {
            polygon = [];
          }
          return {
            id: r.id,
            type: r.type,
            label: r.label,
            polygon,
          };
        });

        const assignmentsWithDetails = await db.designRegionAssignment.findMany({
          where: { designId: design.id },
          include: { region: true, material: true },
        });

        ctxState.assignments = assignmentsWithDetails.map((a) => ({
          regionId: a.regionId,
          regionLabel: a.region.label,
          regionType: a.region.type,
          material: {
            name: a.material.name,
            category: a.material.category,
            finish: a.material.finish,
            swatchColors: a.material.swatchColors,
            colorOptions: a.material.colorOptions,
          },
          colorChoice: a.colorChoice,
          colorName: a.colorName,
          finishChoice: a.finishChoice,
        }));
      });

      let resultBuffer: Buffer | null = null;
      let promptUsed = "";

      await ctx.step("Preparing surface map", async () => {
        ctxState.buffer = await storage.get(image.storageKey);
      });

      await ctx.step("Applying materials", async () => {
        const res = await generateVisualization({
          originalBuffer: ctxState.buffer as Buffer,
          mimeType: image.mimeType,
          input: {
            designName: design.name,
            regions: ctxState.regions,
            assignments: ctxState.assignments,
          },
          width: image.width ?? 1024,
          height: image.height ?? 1024,
        });
        resultBuffer = res.imageBuffer;
        promptUsed = res.promptUsed;
      });

      let imageId: string | null = null;
      await ctx.step("Generating visualization", async () => {
        if (!resultBuffer) throw new Error("no image buffer");
        const key = `projects/${design.projectId}/design_${design.id}_v${design.version}_${Date.now().toString(36)}.png`;
        await storage.put(key, resultBuffer, "image/png");
        const meta = await sharp(resultBuffer).metadata();
        const genImage = await db.projectImage.create({
          data: {
            projectId: design.projectId,
            kind: "GENERATED",
            storageKey: key,
            mimeType: "image/png",
            width: meta.width ?? null,
            height: meta.height ?? null,
            sizeBytes: resultBuffer.length,
            designId: design.id,
            versionLabel: `v${design.version}`,
          },
        });
        imageId = genImage.id;
      });

      await ctx.step("Finalizing image", async () => {
        // snapshot current assignments as a version (view/restore support)
        const current = await db.designRegionAssignment.findMany({
          where: { designId: design.id },
        });
        const snapshot = JSON.stringify(
          current.map((a) => ({
            regionId: a.regionId,
            materialId: a.materialId,
            colorChoice: a.colorChoice,
            colorName: a.colorName,
            finishChoice: a.finishChoice,
            customMaterialRate: a.customMaterialRate,
            customLaborRate: a.customLaborRate,
            customWastagePercent: a.customWastagePercent,
          }))
        );
        const existingVersion = await db.designVersion.findFirst({
          where: { designId: design.id, version: design.version },
        });
        if (existingVersion) {
          await db.designVersion.update({
            where: { id: existingVersion.id },
            data: { snapshot, imageId, note: `Generated ${new Date().toLocaleString("en-IN")}` },
          });
        } else {
          await db.designVersion.create({
            data: { designId: design.id, version: design.version, snapshot, imageId, note: `Generated ${new Date().toLocaleString("en-IN")}` },
          });
        }
        // bump version for next generation
        await db.design.update({
          where: { id: design.id },
          data: { status: "GENERATED", promptText: promptUsed, version: { increment: 1 } },
        });
        await db.project.update({ where: { id: design.projectId }, data: { status: "GENERATED" } });
      });

      return { imageId, designId: design.id };
    });

    log.info("visualization job queued", { jobId, designId: design.id });
    return NextResponse.json({ jobId }, { status: 202 });
  } catch (err) {
    return errorResponse(err);
  }
}

export const dynamic = "force-dynamic";
export const maxDuration = 300;
