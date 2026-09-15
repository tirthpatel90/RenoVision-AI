// POST /api/designs/:id/duplicate — duplicate a design concept (assignments copied)

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ownedDesign, serializeDesign } from "@/lib/api-helpers";
import { Errors, errorResponse } from "@/lib/errors";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const design = await ownedDesign(user, id);

    const count = await db.design.count({ where: { projectId: design.projectId } });
    if (count >= 8) throw Errors.validation("You can create up to 8 design concepts per project.");

    const copy = await db.$transaction(async (tx) => {
      const source = await tx.design.findUnique({ where: { id: design.id }, include: { assignments: true } });
      if (!source) throw Errors.notFound("Design");
      const nd = await tx.design.create({
        data: {
          projectId: design.projectId,
          name: `${design.name} (Copy)`,
          description: design.description,
          styleTag: design.styleTag,
          status: source.assignments.length > 0 ? "READY" : "DRAFT",
          version: 1,
        },
      });
      for (const a of source.assignments) {
        await tx.designRegionAssignment.create({
          data: {
            designId: nd.id,
            regionId: a.regionId,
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
      return nd;
    });

    return NextResponse.json({ design: serializeDesign(copy) }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}

export const dynamic = "force-dynamic";
