// POST /api/designs/:id/versions/:versionId/restore — restore a design version.
// Current state is snapshotted first so nothing is lost.

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ownedDesign } from "@/lib/api-helpers";
import { Errors, errorResponse } from "@/lib/errors";

interface SnapshotAssignment {
  regionId: string;
  materialId: string;
  colorChoice?: string | null;
  colorName?: string | null;
  finishChoice?: string | null;
  customMaterialRate?: number | null;
  customLaborRate?: number | null;
  customWastagePercent?: number | null;
}

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string; versionId: string }> }) {
  try {
    const user = await requireUser();
    const { id, versionId } = await params;
    const design = await ownedDesign(user, id);

    const version = await db.designVersion.findFirst({
      where: { id: versionId, designId: design.id },
    });
    if (!version) throw Errors.notFound("Version");

    const snapshot = JSON.parse(version.snapshot) as SnapshotAssignment[];

    // validate all region/material ids still exist
    const regionIds = snapshot.map((s) => s.regionId);
    const materialIds = snapshot.map((s) => s.materialId);
    const regions = await db.detectedRegion.findMany({ where: { id: { in: regionIds }, projectId: design.projectId } });
    const materials = await db.material.findMany({ where: { id: { in: materialIds }, isActive: true } });
    const validRegions = new Set(regions.map((r) => r.id));
    const validMaterials = new Set(materials.map((m) => m.id));
    const restorable = snapshot.filter((s) => validRegions.has(s.regionId) && validMaterials.has(s.materialId));
    if (restorable.length === 0) {
      throw Errors.badRequest("This version's regions no longer exist on the region map, so it can't be restored.");
    }

    await db.$transaction(async (tx) => {
      // safety snapshot of current state
      const current = await tx.designRegionAssignment.findMany({ where: { designId: design.id } });
      if (current.length > 0) {
        const maxVersion = await tx.designVersion.findFirst({ where: { designId: design.id }, orderBy: { version: "desc" } });
        await tx.designVersion.create({
          data: {
            designId: design.id,
            version: (maxVersion?.version ?? 0) + 1,
            snapshot: JSON.stringify(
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
            ),
            note: `Auto-backup before restore ${new Date().toLocaleString("en-IN")}`,
          },
        });
      }

      await tx.designRegionAssignment.deleteMany({ where: { designId: design.id } });
      for (const s of restorable) {
        await tx.designRegionAssignment.create({
          data: {
            designId: design.id,
            regionId: s.regionId,
            materialId: s.materialId,
            colorChoice: s.colorChoice ?? null,
            colorName: s.colorName ?? null,
            finishChoice: s.finishChoice ?? null,
            customMaterialRate: s.customMaterialRate ?? null,
            customLaborRate: s.customLaborRate ?? null,
            customWastagePercent: s.customWastagePercent ?? null,
          },
        });
      }
    });

    return NextResponse.json({ ok: true, restored: restorable.length });
  } catch (err) {
    return errorResponse(err);
  }
}

export const dynamic = "force-dynamic";
