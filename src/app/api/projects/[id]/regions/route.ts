// Region review & correction API.
//   GET  /api/projects/:id/regions — list regions
//   POST /api/projects/:id/regions — add a manual region
//   PUT  /api/projects/:id/regions — bulk-save user corrections (the editor's Save)
// All polygons are validated server-side (geometry.validatePolygon).

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { DetectedRegion } from "@prisma/client";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ownedProject, serializeRegion } from "@/lib/api-helpers";
import { Errors, errorResponse } from "@/lib/errors";
import { polygonArea, REGION_TYPES, validatePolygon } from "@/lib/geometry";

const pointSchema = z.object({ x: z.number().min(-0.05).max(1.05), y: z.number().min(-0.05).max(1.05) });

const regionSchema = z.object({
  id: z.string().optional(),
  type: z.enum(REGION_TYPES as unknown as [string, ...string[]]),
  label: z.string().trim().min(1, "Give the region a name.").max(60),
  polygon: z.array(pointSchema).min(3).max(40),
  confidence: z.number().min(0).max(1).optional(),
  accepted: z.boolean().optional(),
});

const bulkSchema = z.object({ regions: z.array(regionSchema).max(40) });

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const project = await ownedProject(user, id);
    const regions = await db.detectedRegion.findMany({
      where: { projectId: project.id },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
    return NextResponse.json({ regions: regions.map(serializeRegion) });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const project = await ownedProject(user, id);
    const body = await req.json();
    const parsed = regionSchema.safeParse(body);
    if (!parsed.success) throw Errors.validation("We couldn't add that region.", parsed.error.issues);
    const r = parsed.data;

    const check = validatePolygon(r.polygon);
    if (!check.ok) throw Errors.validation(check.reason ?? "That region isn't valid.");

    const count = await db.detectedRegion.count({ where: { projectId: project.id } });
    if (count >= 40) throw Errors.validation("You've reached the maximum of 40 regions for one project.");

    const created = await db.detectedRegion.create({
      data: {
        projectId: project.id,
        imageId: (await db.projectImage.findFirst({
          where: { projectId: project.id, kind: "ORIGINAL" },
          orderBy: { createdAt: "desc" },
        }))?.id ?? "",
        type: r.type,
        label: r.label,
        polygon: JSON.stringify(r.polygon),
        confidence: r.confidence ?? 1,
        areaRatio: polygonArea(r.polygon),
        accepted: true,
        source: "manual",
        sortOrder: count,
      },
    });
    return NextResponse.json({ region: serializeRegion(created) }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}

// PUT — bulk save corrections (transactional replace)
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const project = await ownedProject(user, id);
    const body = await req.json();
    const parsed = bulkSchema.safeParse(body);
    if (!parsed.success) throw Errors.validation("We couldn't save those changes.", parsed.error.issues);

    for (const r of parsed.data.regions) {
      const check = validatePolygon(r.polygon);
      if (!check.ok) {
        throw Errors.validation(`Region "${r.label}": ${check.reason}`);
      }
    }

    const image = await db.projectImage.findFirst({
      where: { projectId: project.id, kind: "ORIGINAL" },
      orderBy: { createdAt: "desc" },
    });
    const regions = await db.$transaction(async (tx) => {
      // preserve existing region IDs where possible so design assignments survive
      const existing = await tx.detectedRegion.findMany({ where: { projectId: project.id } });
      const existingIds = new Set(existing.map((e) => e.id));
      const incomingIds = new Set(parsed.data.regions.filter((r) => r.id).map((r) => r.id as string));
      const toDelete = [...existingIds].filter((eid) => !incomingIds.has(eid));
      if (toDelete.length) {
        await tx.detectedRegion.deleteMany({ where: { id: { in: toDelete } } });
      }
      const out: DetectedRegion[] = [];
      let order = 0;
      for (const r of parsed.data.regions) {
        const data = {
          type: r.type,
          label: r.label,
          polygon: JSON.stringify(r.polygon),
          areaRatio: polygonArea(r.polygon),
          accepted: r.accepted ?? true,
          source: "corrected" as const,
          sortOrder: order++,
        };
        if (r.id && existingIds.has(r.id)) {
          const prev = existing.find((e) => e.id === r.id);
          out.push(
            await tx.detectedRegion.update({
              where: { id: r.id },
              data: { ...data, source: prev?.source === "manual" ? "manual" : "corrected" },
            })
          );
        } else {
          out.push(
            await tx.detectedRegion.create({
              data: { ...data, projectId: project.id, imageId: image?.id ?? "", confidence: r.confidence ?? 1, source: "manual" },
            })
          );
        }
      }
      return out;
    });

    return NextResponse.json({ regions: regions.map(serializeRegion) });
  } catch (err) {
    return errorResponse(err);
  }
}

export const dynamic = "force-dynamic";
