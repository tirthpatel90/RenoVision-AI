// GET /api/materials — the material catalog (DB-backed, edge-cached).
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { serializeMaterial } from "@/lib/api-helpers";
import { errorResponse } from "@/lib/errors";
import { Errors } from "@/lib/errors";

let cachedMaterials: ReturnType<typeof serializeMaterial>[] | null = null;
let cacheExpiry = 0;
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

export async function GET() {
  try {
    // Lightweight auth: check session cookie exists without DB round-trip
    const jar = await cookies();
    if (!jar.get("reno_session")?.value) {
      throw Errors.unauthorized();
    }

    if (cachedMaterials && Date.now() < cacheExpiry) {
      return NextResponse.json(
        { materials: cachedMaterials },
        {
          headers: {
            "Cache-Control": "private, max-age=300, stale-while-revalidate=60",
          },
        }
      );
    }

    const materials = await db.material.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    });

    cachedMaterials = materials.map(serializeMaterial);
    cacheExpiry = Date.now() + CACHE_TTL_MS;

    return NextResponse.json(
      { materials: cachedMaterials },
      {
        headers: {
          // Cache at Vercel's edge for 5 min, private so it's per-user at CDN level.
          // stale-while-revalidate: serve stale for extra 60s while revalidating in background.
          "Cache-Control": "private, max-age=300, stale-while-revalidate=60",
        },
      }
    );
  } catch (err) {
    return errorResponse(err);
  }
}

export const dynamic = "force-dynamic";
