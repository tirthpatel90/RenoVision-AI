// POST /api/designs/:id/preferred — mark this design as the preferred concept
// (exclusive within the project)

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ownedDesign, serializeDesign } from "@/lib/api-helpers";
import { errorResponse } from "@/lib/errors";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const design = await ownedDesign(user, id);
    await db.$transaction(async (tx) => {
      await tx.design.updateMany({ where: { projectId: design.projectId }, data: { isPreferred: false } });
      await tx.design.update({ where: { id: design.id }, data: { isPreferred: true } });
    });
    const updated = await db.design.findUnique({ where: { id: design.id } });
    return NextResponse.json({ design: serializeDesign(updated!) });
  } catch (err) {
    return errorResponse(err);
  }
}

export const dynamic = "force-dynamic";
