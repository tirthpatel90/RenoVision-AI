import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ownedProject, readJson, serializeImage, serializeRegion, serializeDesign, parseJsonField } from "@/lib/api-helpers";
import { Errors, errorResponse } from "@/lib/errors";

const patchSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
});

// GET /api/projects/:id — full project state (drives the whole workspace)
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const project = await ownedProject(user, id);

    const images = await db.projectImage.findMany({
      where: { projectId: project.id },
      orderBy: { createdAt: "asc" },
    });

    // Determine the currently active ORIGINAL image (most recently uploaded)
    const activeOriginal = [...images].reverse().find((i) => i.kind === "ORIGINAL");

    const [regions, analyses, designs, measurementProfiles] = await Promise.all([
      activeOriginal
        ? db.detectedRegion.findMany({
            where: { projectId: project.id, imageId: activeOriginal.id },
            orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          })
        : Promise.resolve([]),
      activeOriginal
        ? db.analysisResult.findMany({
            where: { projectId: project.id, imageId: activeOriginal.id },
            orderBy: { createdAt: "desc" },
            take: 1,
          })
        : Promise.resolve([]),
      db.design.findMany({
        where: { projectId: project.id, status: { not: "ARCHIVED" } },
        orderBy: { createdAt: "asc" },
        include: {
          assignments: { include: { region: true, material: true } },
          versions: { orderBy: { version: "desc" } },
          estimates: { orderBy: { createdAt: "desc" }, include: { items: true } },
          reports: { orderBy: { createdAt: "desc" } },
        },
      }),
      db.measurementProfile.findMany({ where: { projectId: project.id }, orderBy: { updatedAt: "desc" } }),
    ]);

    const generatedImages = images.filter((i) => i.kind === "GENERATED");
    const latestGeneratedByDesign = new Map<string, typeof generatedImages[number]>();
    for (const g of [...generatedImages].sort((x, y) => y.createdAt.getTime() - x.createdAt.getTime())) {
      if (g.designId && !latestGeneratedByDesign.has(g.designId)) {
        latestGeneratedByDesign.set(g.designId, g);
      }
    }
    const estimateByDesign = new Map<string, unknown>();
    for (const d of designs) {
      const est = d.estimates[0];
      if (est) estimateByDesign.set(d.id, est);
    }

    return NextResponse.json({
      project: {
        id: project.id,
        name: project.name,
        description: project.description,
        status: project.status,
        createdAt: project.createdAt,
        updatedAt: project.updatedAt,
      },
      images: images.filter((i) => i.kind !== "GENERATED").map(serializeImage),
      generatedImages: generatedImages.map(serializeImage),
      regions: regions.map(serializeRegion),
      analysis: analyses[0]
        ? {
            id: analyses[0].id,
            usable: analyses[0].usable,
            overallVerdict: analyses[0].overallVerdict,
            qualityReport: parseJsonField(analyses[0].qualityReport, { checks: [] }),
            detector: analyses[0].detector,
            createdAt: analyses[0].createdAt,
          }
        : null,
      designs: designs.map((d) => {
        const latestGenerated = d.id ? latestGeneratedByDesign.get(d.id) ?? null : null;
        return serializeDesign(d, {
          assignments: d.assignments.map((a) => ({
            id: a.id,
            regionId: a.regionId,
            materialId: a.materialId,
            regionLabel: a.region.label,
            regionType: a.region.type,
            colorChoice: a.colorChoice,
            colorName: a.colorName,
            finishChoice: a.finishChoice,
            customMaterialRate: a.customMaterialRate,
            customLaborRate: a.customLaborRate,
            customWastagePercent: a.customWastagePercent,
            material: {
              id: a.material.id,
              name: a.material.name,
              category: a.material.category,
              unit: a.material.unit,
              coverage: a.material.coverage,
              wastagePercent: a.material.wastagePercent,
              materialRate: a.material.materialRate,
              laborRate: a.material.laborRate,
              laborBasis: a.material.laborBasis,
              swatchColors: parseJsonField<string[]>(a.material.swatchColors, []),
            },
          })),
          versions: d.versions.map((v) => ({
            id: v.id,
            version: v.version,
            imageId: v.imageId,
            createdAt: v.createdAt,
            note: v.note,
          })),
          generatedImage: latestGenerated ? serializeImage(latestGenerated) : null,
          estimate: d.estimates[0] ? serializeEstimateShallow(d.estimates[0]) : null,
          reportId: d.reports[0]?.id ?? null,
        });
      }),
      measurementProfile: measurementProfiles[0]
        ? {
            id: measurementProfiles[0].id,
            referenceType: measurementProfiles[0].referenceType,
            refRegionId: measurementProfiles[0].refRegionId,
            refWidthFt: measurementProfiles[0].refWidthFt,
            refHeightFt: measurementProfiles[0].refHeightFt,
            confidence: measurementProfiles[0].confidence,
          }
        : null,
    });
  } catch (err) {
    return errorResponse(err);
  }
}

function serializeEstimateShallow(e: {
  id: string;
  grandTotal: number;
  totalMaterialCost: number;
  totalLaborCost: number;
  lowEstimate: number;
  highEstimate: number;
  totalArea: number;
}) {
  return {
    id: e.id,
    grandTotal: e.grandTotal,
    totalMaterialCost: e.totalMaterialCost,
    totalLaborCost: e.totalLaborCost,
    lowEstimate: e.lowEstimate,
    highEstimate: e.highEstimate,
    totalArea: e.totalArea,
  };
}

// PATCH /api/projects/:id — rename / edit description
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const project = await ownedProject(user, id);
    const body = await readJson<unknown>(req);
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) throw Errors.validation("Please check the highlighted fields.", parsed.error.issues);

    const updated = await db.project.update({
      where: { id: project.id },
      data: parsed.data,
    });
    return NextResponse.json({ project: { id: updated.id, name: updated.name, description: updated.description, status: updated.status } });
  } catch (err) {
    return errorResponse(err);
  }
}

// DELETE /api/projects/:id — soft delete (recoverable window not exposed; data purged by admin job)
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const project = await ownedProject(user, id);
    await db.project.update({ where: { id: project.id }, data: { deletedAt: new Date() } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}

export const dynamic = "force-dynamic";
