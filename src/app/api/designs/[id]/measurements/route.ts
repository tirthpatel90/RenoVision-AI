// Measurement API.
//   GET /api/designs/:id/measurements — computed measurements for this project
//   PUT /api/designs/:id/measurements — save/replace reference measurement
//       (user-provided dimensions improve the scale + confidence)

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ownedDesign } from "@/lib/api-helpers";
import { Errors, errorResponse } from "@/lib/errors";
import { computeMeasurements } from "@/lib/domain/measurement";
import { polygonArea } from "@/lib/geometry";

async function computeForProject(projectId: string) {
  const [image, regions, profile] = await Promise.all([
    db.projectImage.findFirst({ where: { projectId, kind: "ORIGINAL" }, orderBy: { createdAt: "desc" } }),
    db.detectedRegion.findMany({ where: { projectId }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
    db.measurementProfile.findFirst({ where: { projectId }, orderBy: { updatedAt: "desc" } }),
  ]);
  if (!image) throw Errors.badRequest("Upload a photo first.");
  const result = computeMeasurements({
    regions: regions.map((r) => ({
      id: r.id,
      type: r.type,
      label: r.label,
      polygon: JSON.parse(r.polygon) as Array<{ x: number; y: number }>,
      areaRatio: polygonArea(JSON.parse(r.polygon) as Array<{ x: number; y: number }>),
      accepted: r.accepted,
    })),
    imageWidth: image.width ?? 1024,
    imageHeight: image.height ?? 1024,
    reference: profile
      ? {
          referenceType: profile.referenceType,
          refRegionId: profile.refRegionId,
          refWidthFt: profile.refWidthFt,
          refHeightFt: profile.refHeightFt,
        }
      : null,
  });
  return result;
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const design = await ownedDesign(user, id);
    const result = await computeForProject(design.projectId);
    return NextResponse.json({ measurements: result });
  } catch (err) {
    return errorResponse(err);
  }
}

const putSchema = z.object({
  referenceType: z.enum(["DOOR", "WINDOW", "WALL_WIDTH", "OTHER"]).default("OTHER"),
  refRegionId: z.string().nullable().optional(),
  refWidthFt: z.number().positive("Width must be greater than zero.").max(500).nullable().optional(),
  refHeightFt: z.number().positive("Height must be greater than zero.").max(500).nullable().optional(),
});

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const design = await ownedDesign(user, id);
    const body = await req.json();
    const parsed = putSchema.safeParse(body);
    if (!parsed.success) throw Errors.validation("Please check the reference measurement.", parsed.error.issues);
    const d = parsed.data;

    if (d.refRegionId) {
      const region = await db.detectedRegion.findFirst({ where: { id: d.refRegionId, projectId: design.projectId } });
      if (!region) throw Errors.validation("That reference region no longer exists.");
    }
    if (!d.refWidthFt && !d.refHeightFt) {
      throw Errors.validation("Enter at least a width (in feet) for the reference.");
    }

    // upsert the project's measurement profile
    const existing = await db.measurementProfile.findFirst({ where: { projectId: design.projectId } });
    const data = {
      referenceType: d.referenceType,
      refRegionId: d.refRegionId ?? null,
      refWidthFt: d.refWidthFt ?? null,
      refHeightFt: d.refHeightFt ?? null,
    };
    if (existing) {
      await db.measurementProfile.update({ where: { id: existing.id }, data });
    } else {
      await db.measurementProfile.create({
        data: { projectId: design.projectId, designId: design.id, ...data, assumptions: "[]" },
      });
    }

    const result = await computeForProject(design.projectId);
    return NextResponse.json({ measurements: result });
  } catch (err) {
    return errorResponse(err);
  }
}

export const dynamic = "force-dynamic";
