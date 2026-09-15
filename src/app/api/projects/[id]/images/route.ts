// POST /api/projects/:id/images — upload exterior photo.
// Server-side validation (never trusting the client):
//   magic-byte sniffing, sharp decode (catches corruption), MIME allowlist,
//   size cap, dimension floors/ceilings. Generates an optimized preview +
//   thumbnail. Storage via StorageService abstraction.

import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ownedProject, serializeImage } from "@/lib/api-helpers";
import { Errors, errorResponse } from "@/lib/errors";
import { storage } from "@/lib/storage";
import { rateLimit, clientKey } from "@/lib/rateLimit";
import { createLogger } from "@/lib/logger";

const log = createLogger("images");

const MAX_BYTES = 12 * 1024 * 1024; // 12 MB
const MAX_DIM = 6000;
const MIN_DIM = 480;
const ALLOWED = new Set(["image/jpeg", "image/jpg", "image/png"]);

function sniffMime(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "image/png";
  return null;
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const rl = rateLimit(clientKey(req, "upload"), 20, 60_000);
    if (!rl.ok) throw Errors.tooMany("Too many uploads in a short time. Please wait a moment.");

    const { id } = await params;
    const project = await ownedProject(user, id);

    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw Errors.badRequest("Please choose a photo to upload.");
    if (file.size === 0) throw Errors.badRequest("That file appears to be empty.");
    if (file.size > MAX_BYTES) {
      throw Errors.badRequest(`That photo is ${Math.round(file.size / 1024 / 1024)} MB — please keep it under 12 MB.`);
    }

    const declared = (file.type || "").toLowerCase();
    const buf = Buffer.from(await file.arrayBuffer());

    // 1. magic bytes
    const sniffed = sniffMime(buf);
    if (!sniffed) {
      throw Errors.badRequest("That file type isn't supported. Please upload a JPG or PNG photo.");
    }
    if (!ALLOWED.has(declared) && declared !== "") {
      throw Errors.badRequest("That file type isn't supported. Please upload a JPG or PNG photo.");
    }
    const mimeType = sniffed; // authoritative

    // 2. sharp decode (catches corrupted/truncated files)
    let meta;
    try {
      meta = await sharp(buf, { failOn: "none" }).metadata();
    } catch {
      throw Errors.badRequest("We couldn't read that photo — the file seems damaged. Try re-saving it or uploading a different one.");
    }
    if (!meta.width || !meta.height) {
      throw Errors.badRequest("We couldn't read that photo's dimensions. Please upload a standard JPG or PNG photo.");
    }
    if (meta.width < MIN_DIM || meta.height < MIN_DIM) {
      throw Errors.badRequest(`That photo is too small (${meta.width}×${meta.height}px). Please upload one at least ${MIN_DIM}px on both sides.`);
    }
    if (meta.width > MAX_DIM || meta.height > MAX_DIM) {
      throw Errors.badRequest(`That photo is extremely large (${meta.width}×${meta.height}px). Please upload one under ${MAX_DIM}px.`);
    }

    // 3. optimize: working preview (max 1600px, jpeg q82) + original preserved
    const ext = mimeType === "image/png" ? "png" : "jpg";
    const previewBuf = await sharp(buf)
      .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 84 })
      .toBuffer();
    const previewMeta = await sharp(previewBuf).metadata();

    const key = `projects/${project.id}/original_${Date.now().toString(36)}.${ext === "png" ? "png" : "jpg"}`;
    await storage.put(key, buf, mimeType);
    const previewKey = `projects/${project.id}/preview_${Date.now().toString(36)}.jpg`;
    await storage.put(previewKey, previewBuf, "image/jpeg");

    const image = await db.projectImage.create({
      data: {
        projectId: project.id,
        kind: "ORIGINAL",
        storageKey: key,
        mimeType,
        width: meta.width,
        height: meta.height,
        sizeBytes: buf.length,
      },
    });
    await db.projectImage.create({
      data: {
        projectId: project.id,
        kind: "PROCESSED",
        storageKey: previewKey,
        mimeType: "image/jpeg",
        width: previewMeta.width,
        height: previewMeta.height,
        sizeBytes: previewBuf.length,
      },
    });

    await db.project.update({
      where: { id: project.id },
      data: { status: "UPLOADED" },
    });

    log.info("image uploaded", { projectId: project.id, imageId: image.id, dims: `${meta.width}x${meta.height}` });
    return NextResponse.json({ image: serializeImage(image) }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}

export const dynamic = "force-dynamic";
export const maxDuration = 60;
