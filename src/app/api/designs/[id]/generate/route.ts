// POST /api/designs/:id/generate — kick off the AI visualization job.
// Non-blocking: creates a Job (QUEUED) and returns immediately; the frontend
// polls GET /api/jobs/:id for step-by-step progress.
// The pipeline: snapshot assignments → generate structure-preserved image →
// save version + generated image → mark design GENERATED.
// Failures never corrupt design state (previous generated image is preserved).

import { NextRequest, NextResponse, after } from "next/server";
import sharp from "sharp";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ownedDesign } from "@/lib/api-helpers";
import { Errors, errorResponse } from "@/lib/errors";
import { storage } from "@/lib/storage";
import { createJob, runJob } from "@/lib/jobs/runner";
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
      idempotencyKey: `viz-v${design.version}-${Date.now().toString(36)}`,
      steps: [
        { label: "Preparing surface map", status: "pending" },
        { label: "Applying materials", status: "pending" },
        { label: "Saving visualization", status: "pending" },
      ],
    });

    await db.design.update({ where: { id: design.id }, data: { status: "GENERATING" } });
    await db.project.update({ where: { id: design.projectId }, data: { status: "GENERATING" } });

    // Pre-fetch ALL data needed by the job closure BEFORE fire-and-forget.
    // This avoids redundant DB queries inside the job (assignments already fetched above for validation).
    const allDbRegions = await db.detectedRegion.findMany({
      where: { projectId: design.projectId },
    });
    const preloadedRegions: RegionSpatial[] = allDbRegions.map((r) => {
      let polygon: Array<{ x: number; y: number }> = [];
      try { polygon = JSON.parse(r.polygon); } catch { /* empty */ }
      return { id: r.id, type: r.type, label: r.label, polygon };
    });

    const preloadedAssignments: VisualizationAssignmentInput[] = assignments.map((a) => ({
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

    // Pre-load image buffer from storage (overlaps with DB writes above on Vercel)
    const preloadedBuffer = await storage.get(image.storageKey);

    // Execute job: registered with after() so Vercel serverless keeps container alive
    const jobPromise = runJob(jobId, async (ctx) => {
      let resultBuffer: Buffer | null = null;
      let promptUsed = "";

      await ctx.step("Preparing surface map", async () => {
        // Data already pre-loaded — no DB or storage calls here
      });

      await ctx.step("Applying materials", async () => {
        const res = await generateVisualization({
          originalBuffer: preloadedBuffer,
          mimeType: image.mimeType,
          input: {
            designName: design.name,
            regions: preloadedRegions,
            assignments: preloadedAssignments,
          },
          width: image.width ?? 1024,
          height: image.height ?? 1024,
        });
        resultBuffer = res.imageBuffer;
        promptUsed = res.promptUsed;
      });

      let imageId: string | null = null;
      await ctx.step("Saving visualization", async () => {
        if (!resultBuffer) throw new Error("no image buffer");
        const key = `projects/${design.projectId}/design_${design.id}_v${design.version}_${Date.now().toString(36)}.png`;
        const meta = await sharp(resultBuffer).metadata();

        // Upload to storage and create DB records in parallel
        const [, genImage] = await Promise.all([
          storage.put(key, resultBuffer, "image/png"),
          db.projectImage.create({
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
          }),
        ]);
        imageId = genImage.id;

        // Version snapshot + design/project status update (fire in parallel)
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
        await Promise.all([
          existingVersion
            ? db.designVersion.update({
                where: { id: existingVersion.id },
                data: { snapshot, imageId, note: `Generated ${new Date().toLocaleString("en-IN")}` },
              })
            : db.designVersion.create({
                data: { designId: design.id, version: design.version, snapshot, imageId, note: `Generated ${new Date().toLocaleString("en-IN")}` },
              }),
          db.design.update({
            where: { id: design.id },
            data: { status: "GENERATED", promptText: promptUsed, version: { increment: 1 } },
          }),
          db.project.update({ where: { id: design.projectId }, data: { status: "GENERATED" } }),
        ]);
      });

      return { imageId, designId: design.id };
    });

    if (typeof after === "function") {
      after(jobPromise);
    }

    log.info("visualization job queued", { jobId, designId: design.id });
    return NextResponse.json({ jobId }, { status: 202 });
  } catch (err) {
    return errorResponse(err);
  }
}

export const dynamic = "force-dynamic";
export const maxDuration = 300;
