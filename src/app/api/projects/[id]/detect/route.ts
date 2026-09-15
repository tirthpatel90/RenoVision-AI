// POST /api/projects/:id/detect — exterior structure detection (VLM segmentation
// with heuristic fallback). Replaces any existing regions (reset semantics:
// a fresh detection rerun). Returns the detected regions for user correction.

import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import type { DetectedRegion } from "@prisma/client";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ownedProject, serializeRegion } from "@/lib/api-helpers";
import { Errors, errorResponse } from "@/lib/errors";
import { storage } from "@/lib/storage";
import { detectRegions } from "@/lib/ai/segmentation";
import { polygonArea } from "@/lib/geometry";
import { rateLimit } from "@/lib/rateLimit";
import { createLogger } from "@/lib/logger";

const log = createLogger("detect");

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const project = await ownedProject(user, id);

    const rl = rateLimit(`detect:${user.id}`, 8, 60_000);
    if (!rl.ok) throw Errors.tooMany("Please wait a few seconds before re-running detection.");

    const image = await db.projectImage.findFirst({
      where: { projectId: project.id, kind: "ORIGINAL" },
      orderBy: { createdAt: "desc" },
    });
    if (!image) throw Errors.badRequest("Upload a photo of your house first.");

    // Prepare image for VLM: preserve aspect ratio (inside fit), max 1600px long side.
    // Critical: do NOT use a square crop — wide landscape house photos would be distorted,
    // causing Gemini to misplace bounding boxes on the wrong parts of the facade.
    const originalBuf = await storage.get(image.storageKey);
    const vlmBuf = await sharp(originalBuf)
      .rotate() // auto-correct EXIF orientation
      .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 85 })
      .toBuffer();
    const dataUrl = `data:image/jpeg;base64,${vlmBuf.toString("base64")}`;

    const result = await detectRegions(dataUrl);

    // replace existing regions in a transaction (designs reference regions via
    // assignments — deleting regions cascades assignments; user is re-detecting
    // so previous corrections are intentionally discarded)
    const regions = await db.$transaction(async (tx) => {
      await tx.detectedRegion.deleteMany({ where: { projectId: project.id } });
      const created: DetectedRegion[] = [];
      let order = 0;
      for (const r of result.regions) {
        created.push(
          await tx.detectedRegion.create({
            data: {
              projectId: project.id,
              imageId: image.id,
              type: r.type,
              label: r.label,
              polygon: JSON.stringify(r.polygon),
              confidence: r.confidence,
              areaRatio: polygonArea(r.polygon),
              accepted: true,
              source: r.source,
              sortOrder: order++,
            },
          })
        );
      }
      return created;
    });

    if (project.status === "ANALYZED" || project.status === "UPLOADED") {
      await db.project.update({ where: { id: project.id }, data: { status: "ANALYZED" } });
    }

    log.info("detection complete", { projectId: project.id, detector: result.detector, count: regions.length });
    return NextResponse.json({ regions: regions.map(serializeRegion), detector: result.detector, note: result.note });
  } catch (err) {
    return errorResponse(err);
  }
}

export const dynamic = "force-dynamic";
export const maxDuration = 180;
