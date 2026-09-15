// GET /api/designs/:id/estimate — latest persisted estimate

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ownedDesign, serializeEstimate } from "@/lib/api-helpers";
import { errorResponse } from "@/lib/errors";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const design = await ownedDesign(user, id);
    const estimate = await db.estimate.findFirst({
      where: { designId: design.id },
      orderBy: { createdAt: "desc" },
      include: { items: true },
    });
    return NextResponse.json({ estimate: estimate ? serializeEstimate(estimate) : null });
  } catch (err) {
    return errorResponse(err);
  }
}

export const dynamic = "force-dynamic";
