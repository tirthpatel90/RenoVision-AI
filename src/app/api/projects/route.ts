import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Errors, errorResponse } from "@/lib/errors";
import { readJson } from "@/lib/api-helpers";

const schema = z.object({
  name: z.string().trim().min(1, "Give your project a name.").max(120),
  description: z.string().trim().max(2000).optional().nullable(),
});

// GET /api/projects — all projects for the authenticated user (soft-deleted excluded)
export async function GET() {
  try {
    const user = await requireUser();
    const projects = await db.project.findMany({
      where: { userId: user.id, deletedAt: null },
      orderBy: { updatedAt: "desc" },
      include: {
        images: { where: { kind: { in: ["ORIGINAL", "GENERATED"] } }, orderBy: { createdAt: "desc" }, take: 3 },
        designs: { include: { estimates: { orderBy: { createdAt: "desc" }, take: 1 } }, orderBy: { createdAt: "asc" } },
      },
    });

    return NextResponse.json({
      projects: projects.map((p) => {
        const preferred = p.designs.find((d) => d.isPreferred) ?? p.designs[0];
        const estimate = preferred?.estimates[0];
        const generated = p.images.find((i) => i.kind === "GENERATED");
        const original = p.images.find((i) => i.kind === "ORIGINAL");
        return {
          id: p.id,
          name: p.name,
          description: p.description,
          status: p.status,
          createdAt: p.createdAt,
          updatedAt: p.updatedAt,
          thumbnailUrl: generated ? `/api/files/${generated.id}` : original ? `/api/files/${original.id}` : null,
          hasGenerated: Boolean(generated),
          designCount: p.designs.length,
          estimatedCost: estimate?.grandTotal ?? null,
          preferredDesignId: preferred?.id ?? null,
          preferredDesignName: preferred?.name ?? null,
        };
      }),
    });
  } catch (err) {
    return errorResponse(err);
  }
}

// POST /api/projects — create a new project
export async function POST(req: NextRequest) {
  try {
    const user = await requireUser();
    const body = await readJson<unknown>(req);
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw Errors.validation("Please name your project.", parsed.error.issues);

    const project = await db.project.create({
      data: {
        userId: user.id,
        name: parsed.data.name,
        description: parsed.data.description ?? null,
        status: "DRAFT",
      },
    });
    return NextResponse.json({ project: { ...project, estimatedCost: null, designCount: 0 } }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}

export const dynamic = "force-dynamic";
