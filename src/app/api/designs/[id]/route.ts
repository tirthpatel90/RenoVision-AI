// PATCH /api/designs/:id — rename / restyle / preferred flag
// DELETE /api/designs/:id — delete a design concept (never silently destroys:
// confirmations happen in the UI; version history is retained until delete)

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ownedDesign, serializeDesign } from "@/lib/api-helpers";
import { Errors, errorResponse } from "@/lib/errors";

const patchSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  styleTag: z.string().trim().max(40).nullable().optional(),
  isPreferred: z.boolean().optional(),
});

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const design = await ownedDesign(user, id);
    const body = await req.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) throw Errors.validation("Please check the highlighted fields.", parsed.error.issues);

    if (parsed.data.isPreferred === true) {
      // exclusive preferred within project
      await db.design.updateMany({ where: { projectId: design.projectId }, data: { isPreferred: false } });
    }

    const updated = await db.design.update({
      where: { id: design.id },
      data: parsed.data,
    });
    return NextResponse.json({ design: serializeDesign(updated) });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const design = await ownedDesign(user, id);
    const remaining = await db.design.count({ where: { projectId: design.projectId } });
    if (remaining <= 1) {
      throw Errors.badRequest("A project needs at least one design concept. Create another before deleting this one.");
    }
    await db.design.delete({ where: { id: design.id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}

export const dynamic = "force-dynamic";
