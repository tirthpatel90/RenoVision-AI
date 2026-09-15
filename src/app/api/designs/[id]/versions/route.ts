// Version history API.
//   GET /api/designs/:id/versions — list design versions (view/restore support)
//   POST /api/designs/:id/versions — snapshot current assignments as a version

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ownedDesign } from "@/lib/api-helpers";
import { Errors, errorResponse } from "@/lib/errors";
import { serializeImage } from "@/lib/api-helpers";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const design = await ownedDesign(user, id);
    const versions = await db.designVersion.findMany({
      where: { designId: design.id },
      orderBy: { version: "desc" },
    });
    const imageIds = versions.map((v) => v.imageId).filter(Boolean) as string[];
    const images = imageIds.length
      ? await db.projectImage.findMany({ where: { id: { in: imageIds } } })
      : [];
    const imageById = new Map(images.map((i) => [i.id, i]));
    return NextResponse.json({
      versions: versions.map((v) => ({
        id: v.id,
        version: v.version,
        note: v.note,
        createdAt: v.createdAt,
        image: v.imageId && imageById.has(v.imageId) ? serializeImage(imageById.get(v.imageId)!) : null,
      })),
    });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const design = await ownedDesign(user, id);
    const assignments = await db.designRegionAssignment.findMany({ where: { designId: design.id } });
    if (assignments.length === 0) throw Errors.badRequest("Nothing to snapshot — assign materials first.");
    const maxVersion = await db.designVersion.findFirst({
      where: { designId: design.id },
      orderBy: { version: "desc" },
    });
    const snapshot = JSON.stringify(
      assignments.map((a) => ({
        regionId: a.regionId,
        materialId: a.materialId,
        colorChoice: a.colorChoice,
        colorName: a.colorName,
        finishChoice: a.finishChoice,
        customMaterialRate: a.customMaterialRate,
        customLaborRate: a.customLaborRate,
        customWastagePercent: a.customWastagePercent,
      }))
    );
    const version = await db.designVersion.create({
      data: {
        designId: design.id,
        version: (maxVersion?.version ?? 0) + 1,
        snapshot,
        note: `Manual snapshot ${new Date().toLocaleString("en-IN")}`,
      },
    });
    return NextResponse.json({ version: { id: version.id, version: version.version, createdAt: version.createdAt } }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}

export const dynamic = "force-dynamic";
