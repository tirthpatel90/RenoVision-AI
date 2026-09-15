// POST /api/projects/:id/regions/reset — discard all manual corrections and
// re-run AI detection from scratch.

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ownedProject } from "@/lib/api-helpers";
import { errorResponse } from "@/lib/errors";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const project = await ownedProject(user, id);
    await db.detectedRegion.deleteMany({ where: { projectId: project.id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}

export const dynamic = "force-dynamic";
