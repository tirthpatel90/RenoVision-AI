// PATCH /api/regions/:id — rename / retype / re-accept a single region
// DELETE /api/regions/:id

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { serializeRegion } from "@/lib/api-helpers";
import { Errors, errorResponse } from "@/lib/errors";
import { polygonArea, REGION_TYPES, validatePolygon } from "@/lib/geometry";

async function ownedRegion(userId: string, regionId: string) {
  const region = await db.detectedRegion.findFirst({
    where: { id: regionId, project: { userId, deletedAt: null } },
  });
  if (!region) throw Errors.notFound("Region");
  return region;
}

const patchSchema = z.object({
  label: z.string().trim().min(1).max(60).optional(),
  type: z.enum(REGION_TYPES as unknown as [string, ...string[]]).optional(),
  polygon: z.array(z.object({ x: z.number(), y: z.number() })).min(3).max(40).optional(),
  accepted: z.boolean().optional(),
});

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const region = await ownedRegion(user.id, id);

    const body = await req.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) throw Errors.validation("We couldn't update that region.", parsed.error.issues);
    const d = parsed.data;

    if (d.polygon) {
      const check = validatePolygon(d.polygon);
      if (!check.ok) throw Errors.validation(check.reason ?? "That region isn't valid.");
    }

    const updated = await db.detectedRegion.update({
      where: { id: region.id },
      data: {
        ...(d.label !== undefined ? { label: d.label } : {}),
        ...(d.type !== undefined ? { type: d.type } : {}),
        ...(d.polygon !== undefined ? { polygon: JSON.stringify(d.polygon), areaRatio: polygonArea(d.polygon) } : {}),
        ...(d.accepted !== undefined ? { accepted: d.accepted } : {}),
        source: "corrected",
      },
    });
    return NextResponse.json({ region: serializeRegion(updated) });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const region = await ownedRegion(user.id, id);
    await db.detectedRegion.delete({ where: { id: region.id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}

export const dynamic = "force-dynamic";
