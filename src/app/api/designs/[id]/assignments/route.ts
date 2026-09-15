// PUT /api/designs/:id/assignments — bulk save region→material assignments
// for a design (autosave target). Transactional; validates every row.

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ownedDesign } from "@/lib/api-helpers";
import { Errors, errorResponse } from "@/lib/errors";

const assignmentSchema = z.object({
  regionId: z.string().min(1),
  materialId: z.string().min(1),
  colorChoice: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(),
  colorName: z.string().trim().max(60).nullable().optional(),
  finishChoice: z.string().trim().max(60).nullable().optional(),
  customMaterialRate: z.number().min(0).max(10_000_000).nullable().optional(),
  customLaborRate: z.number().min(0).max(10_000_000).nullable().optional(),
  customWastagePercent: z.number().min(0).max(100).nullable().optional(),
});

const schema = z.object({
  assignments: z.array(assignmentSchema).max(40),
});

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const design = await ownedDesign(user, id);

    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw Errors.validation("We couldn't save your material choices.", parsed.error.issues);
    const incoming = parsed.data.assignments;

    // validate: regions belong to this project; materials exist & active
    const regionIds = new Set(incoming.map((a) => a.regionId));
    const materialIds = new Set(incoming.map((a) => a.materialId));
    const regions = await db.detectedRegion.findMany({ where: { id: { in: [...regionIds] }, projectId: design.projectId } });
    const materials = await db.material.findMany({ where: { id: { in: [...materialIds] }, isActive: true } });
    const validRegionIds = new Set(regions.map((r) => r.id));
    const validMaterialIds = new Set(materials.map((m) => m.id));
    for (const a of incoming) {
      if (!validRegionIds.has(a.regionId)) throw Errors.validation("One of the regions no longer exists. Refresh and try again.");
      if (!validMaterialIds.has(a.materialId)) throw Errors.validation("One of the selected materials is no longer available.");
    }

    await db.$transaction(async (tx) => {
      await tx.designRegionAssignment.deleteMany({ where: { designId: design.id } });
      const seen = new Set<string>();
      const toCreate: Array<{
        designId: string;
        regionId: string;
        materialId: string;
        colorChoice: string | null;
        colorName: string | null;
        finishChoice: string | null;
        customMaterialRate: number | null;
        customLaborRate: number | null;
        customWastagePercent: number | null;
      }> = [];
      for (const a of incoming) {
        if (seen.has(a.regionId)) continue; // one assignment per region
        seen.add(a.regionId);
        toCreate.push({
          designId: design.id,
          regionId: a.regionId,
          materialId: a.materialId,
          colorChoice: a.colorChoice ?? null,
          colorName: a.colorName ?? null,
          finishChoice: a.finishChoice ?? null,
          customMaterialRate: a.customMaterialRate ?? null,
          customLaborRate: a.customLaborRate ?? null,
          customWastagePercent: a.customWastagePercent ?? null,
        });
      }
      if (toCreate.length > 0) {
        await tx.designRegionAssignment.createMany({ data: toCreate });
      }
      if (incoming.length > 0 && design.status === "DRAFT") {
        await tx.design.update({ where: { id: design.id }, data: { status: "READY" } });
      }
    });

    return NextResponse.json({ ok: true, saved: incoming.length });
  } catch (err) {
    return errorResponse(err);
  }
}

export const dynamic = "force-dynamic";
