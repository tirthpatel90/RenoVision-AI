// GET /api/materials/:id
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { serializeMaterial } from "@/lib/api-helpers";
import { Errors, errorResponse } from "@/lib/errors";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireUser();
    const { id } = await params;
    const material = await db.material.findFirst({ where: { id, isActive: true } });
    if (!material) throw Errors.notFound("Material");
    return NextResponse.json({ material: serializeMaterial(material) });
  } catch (err) {
    return errorResponse(err);
  }
}

export const dynamic = "force-dynamic";
