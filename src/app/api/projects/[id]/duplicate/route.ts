// POST /api/projects/:id/duplicate — copies project (image + regions + designs),
// excluding generated images and reports (they can be regenerated).

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ownedProject } from "@/lib/api-helpers";
import { errorResponse } from "@/lib/errors";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const source = await ownedProject(user, id);

    const copy = await db.$transaction(async (tx) => {
      const newProject = await tx.project.create({
        data: {
          userId: user.id,
          name: `${source.name} (Copy)`,
          description: source.description,
          status: source.status === "COMPLETED" ? "ESTIMATED" : source.status,
        },
      });

      // copy original image record (same storage key — immutable file, new row)
      const original = await tx.projectImage.findFirst({
        where: { projectId: source.id, kind: "ORIGINAL" },
      });
      let newImageId: string | null = null;
      if (original) {
        const imgCopy = await tx.projectImage.create({
          data: {
            projectId: newProject.id,
            kind: "ORIGINAL",
            storageKey: original.storageKey,
            mimeType: original.mimeType,
            width: original.width,
            height: original.height,
            sizeBytes: original.sizeBytes,
          },
        });
        newImageId = imgCopy.id;
      }

      // copy regions
      const regions = await tx.detectedRegion.findMany({ where: { projectId: source.id } });
      const regionIdMap = new Map<string, string>();
      let order = 0;
      for (const r of regions) {
        const nr = await tx.detectedRegion.create({
          data: {
            projectId: newProject.id,
            imageId: newImageId ?? r.imageId,
            type: r.type,
            label: r.label,
            polygon: r.polygon,
            confidence: r.confidence,
            areaRatio: r.areaRatio,
            accepted: r.accepted,
            source: r.source,
            sortOrder: order++,
          },
        });
        regionIdMap.set(r.id, nr.id);
      }

      // copy designs + assignments (no estimates/reports/generated images)
      const designs = await tx.design.findMany({
        where: { projectId: source.id },
        include: { assignments: true },
      });
      for (const d of designs) {
        const nd = await tx.design.create({
          data: {
            projectId: newProject.id,
            name: d.name,
            description: d.description,
            styleTag: d.styleTag,
            status: "READY",
            isPreferred: d.isPreferred,
            version: d.version,
            promptText: d.promptText,
          },
        });
        for (const a of d.assignments) {
          const mappedRegion = regionIdMap.get(a.regionId);
          if (!mappedRegion) continue;
          await tx.designRegionAssignment.create({
            data: {
              designId: nd.id,
              regionId: mappedRegion,
              materialId: a.materialId,
              colorChoice: a.colorChoice,
              colorName: a.colorName,
              finishChoice: a.finishChoice,
              customMaterialRate: a.customMaterialRate,
              customLaborRate: a.customLaborRate,
              customWastagePercent: a.customWastagePercent,
            },
          });
        }
      }

      // copy measurement profile
      const mp = await tx.measurementProfile.findFirst({ where: { projectId: source.id } });
      if (mp) {
        await tx.measurementProfile.create({
          data: {
            projectId: newProject.id,
            referenceType: mp.referenceType,
            refRegionId: regionIdMap.get(mp.refRegionId ?? "") ?? null,
            refWidthFt: mp.refWidthFt,
            refHeightFt: mp.refHeightFt,
            scaleFtPerPx: mp.scaleFtPerPx,
            confidence: mp.confidence,
            assumptions: mp.assumptions,
          },
        });
      }

      return newProject;
    });

    return NextResponse.json({ project: { id: copy.id, name: copy.name } }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
