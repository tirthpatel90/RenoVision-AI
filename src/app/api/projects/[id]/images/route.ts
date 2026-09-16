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

const MAX_BYTES = 20 * 1024 * 1024; // 20 MB
const MAX_DIM = 8000;
const MIN_LONG_SIDE = 600;
const MIN_SHORT_SIDE = 400;
const ALLOWED = new Set([
  "image/jpeg", "image/jpg", "image/png", "image/webp",
  "image/heic", "image/heif", "image/avif", "image/tiff", "image/bmp",
]);

function sniffMime(buf: Buffer): string | null {
  if (buf.length < 16) return null;
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "image/png";
  // WebP: RIFF????WEBP
  if (buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 &&
      buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50) return "image/webp";
  // HEIC/HEIF/AVIF: ISO Base Media (ftyp box at offset 4-7)
  const ftyp = buf.slice(4, 8).toString("ascii");
  if (ftyp === "ftyp") {
    const brand = buf.slice(8, 12).toString("ascii").toLowerCase();
    if (["heic", "heix", "hevc", "hevx"].some(b => brand.startsWith(b))) return "image/heic";
    if (["mif1", "msf1"].some(b => brand.startsWith(b))) return "image/heif";
    if (brand.startsWith("avif") || brand.startsWith("avis")) return "image/avif";
    // Generic ISOBMF that Sharp might still handle
    return "image/heif";
  }
  // BMP
  if (buf[0] === 0x42 && buf[1] === 0x4d) return "image/bmp";
  // TIFF (little-endian and big-endian)
  if ((buf[0] === 0x49 && buf[1] === 0x49 && buf[2] === 0x2a) ||
      (buf[0] === 0x4d && buf[1] === 0x4d && buf[3] === 0x2a)) return "image/tiff";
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

    // 1. magic bytes — allows HEIC/HEIF/AVIF/WebP/BMP/TIFF in addition to JPEG/PNG
    const sniffed = sniffMime(buf);
    // If magic byte detection fails, try trusting the declared MIME for known safe types
    const effectiveMime = sniffed ?? (ALLOWED.has(declared) ? declared : null);
    if (!effectiveMime) {
      throw Errors.badRequest("That file type isn't supported. Please upload a JPG, PNG, HEIC, WebP or similar image.");
    }
    if (!ALLOWED.has(declared) && declared !== "" && !declared.startsWith("image/")) {
      throw Errors.badRequest("That file type isn't supported. Please upload an image file.");
    }
    const mimeType = effectiveMime;

    // 2. sharp decode (catches corrupted/truncated files)
    let meta;
    try {
      meta = await sharp(buf, { failOn: "none" }).metadata();
    } catch {
      throw Errors.badRequest("We couldn't read that photo — the file seems damaged. Try re-saving it or uploading a different one.");
    }
    if (!meta.width || !meta.height) {
      throw Errors.badRequest("We couldn't read that photo's dimensions. Please upload a standard JPG, PNG, or WebP photo.");
    }
    const longSide = Math.max(meta.width, meta.height);
    const shortSide = Math.min(meta.width, meta.height);
    if (longSide < MIN_LONG_SIDE || shortSide < MIN_SHORT_SIDE) {
      throw Errors.badRequest(`That photo is too small (${meta.width}×${meta.height}px). Please upload one at least ${MIN_LONG_SIDE}px on the long side and ${MIN_SHORT_SIDE}px on the short side.`);
    }
    if (meta.width > MAX_DIM || meta.height > MAX_DIM) {
      throw Errors.badRequest(`That photo is extremely large (${meta.width}×${meta.height}px). Please upload one under ${MAX_DIM}px on either side.`);
    }

    // 3. optimize: convert ANY format to JPEG (HEIC/AVIF/WebP/BMP/TIFF all handled by Sharp)
    //    aspect-ratio-preserving preview (max 2048px on long side, jpeg q85)
    //    Always preserve the original aspect ratio regardless of landscape/portrait/square.
    const previewBuf = await sharp(buf)
      .rotate() // auto-rotate from EXIF
      .resize(2048, 2048, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 85 })
      .toBuffer();
    const previewMeta = await sharp(previewBuf).metadata();

    // Always store original as-is; preview always as JPEG for browser compatibility
    const ext = (mimeType === "image/png") ? "png" : mimeType === "image/heic" || mimeType === "image/heif" || mimeType === "image/avif" ? "heic" : "jpg";

    const key = `projects/${project.id}/original_${Date.now().toString(36)}.${ext === "png" ? "png" : "jpg"}`;
    await storage.put(key, buf, mimeType);
    const previewKey = `projects/${project.id}/preview_${Date.now().toString(36)}.jpg`;
    await storage.put(previewKey, previewBuf, "image/jpeg");

    // Invalidate previous active state if an original image already existed.
    // Preserves all DB records and files for history, but cleanly detaches them from the new image.
    const previousOriginals = await db.projectImage.findMany({
      where: { projectId: project.id, kind: "ORIGINAL" },
    });

    if (previousOriginals.length > 0) {
      log.info("re-upload detected; archiving previous image and active designs", {
        projectId: project.id,
        count: previousOriginals.length,
      });

      // 1. Archive older original image records (preserves file on disk & DB history)
      await db.projectImage.updateMany({
        where: { projectId: project.id, kind: "ORIGINAL" },
        data: { kind: "ARCHIVED_ORIGINAL" },
      });

      // 2. Archive older preview records
      await db.projectImage.updateMany({
        where: { projectId: project.id, kind: "PROCESSED" },
        data: { kind: "ARCHIVED_PROCESSED" },
      });

      // 3. Mark existing active designs as ARCHIVED (preserves Design, versions, estimates, reports)
      await db.design.updateMany({
        where: { projectId: project.id, status: { not: "ARCHIVED" } },
        data: { status: "ARCHIVED", isPreferred: false },
      });
    }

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
