// GET /api/materials — the material catalog (DB-backed, cached briefly).
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { serializeMaterial } from "@/lib/api-helpers";
import { errorResponse } from "@/lib/errors";

export async function GET() {
  try {
    await requireUser(); // catalog requires sign-in (could be public if desired)
    const materials = await db.material.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    });
    // brief in-memory cache — catalog changes are rare
    return NextResponse.json(
      { materials: materials.map(serializeMaterial) },
      { headers: { "Cache-Control": "private, max-age=60" } }
    );
  } catch (err) {
    return errorResponse(err);
  }
}

export const dynamic = "force-dynamic";
