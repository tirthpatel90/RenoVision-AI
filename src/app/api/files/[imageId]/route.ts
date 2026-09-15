// GET /api/files/:imageId — serves project images with ownership checks.
// Private storage paths are never exposed; access is always authorized.
// After ownership verification, generates a short-lived signed URL from Supabase Storage
// and redirects the browser directly to it (avoids streaming bytes through Next.js).

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getAuthUser } from "@/lib/auth";
import { errorResponse } from "@/lib/errors";
import { storage } from "@/lib/storage";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ imageId: string }> }) {
  try {
    const user = await getAuthUser();
    if (!user) {
      return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Please sign in to view this image." } }, { status: 401 });
    }
    const { imageId } = await params;
    const image = await db.projectImage.findFirst({
      where: { id: imageId, project: { userId: user.id, deletedAt: null } },
    });
    if (!image) {
      return NextResponse.json({ error: { code: "NOT_FOUND", message: "Image not found." } }, { status: 404 });
    }

    // Generate a signed URL (works for both Supabase and local dev fallback).
    const signedUrl = await storage.getSignedUrl(image.storageKey, 3600);

    // Local dev: getSignedUrl returns an internal path — serve bytes directly.
    if (signedUrl.startsWith("/")) {
      const buf = await storage.get(image.storageKey);
      return new NextResponse(new Uint8Array(buf), {
        headers: {
          "Content-Type": image.mimeType,
          "Content-Length": String(buf.length),
          "Cache-Control": "private, max-age=3600",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    // Production: redirect browser to Supabase-hosted signed URL.
    return NextResponse.redirect(signedUrl, {
      status: 302,
      headers: {
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}

export const dynamic = "force-dynamic";
