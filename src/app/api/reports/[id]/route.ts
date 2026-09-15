// GET /api/reports/:id — download the PDF (authorized to owner only)
// After ownership verification, generates a short-lived signed URL from Supabase Storage
// and redirects the browser directly to the PDF (avoids streaming bytes through Next.js).

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getAuthUser } from "@/lib/auth";
import { ownedReport } from "@/lib/api-helpers";
import { storage } from "@/lib/storage";
import { errorResponse } from "@/lib/errors";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getAuthUser();
    if (!user) {
      return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Please sign in to download reports." } }, { status: 401 });
    }
    const { id } = await params;
    const report = await ownedReport(user, id);

    // Generate a signed URL (works for both Supabase and local dev fallback).
    const signedUrl = await storage.getSignedUrl(report.storageKey, 3600);

    // Local dev: getSignedUrl returns an internal path — serve bytes directly.
    if (signedUrl.startsWith("/")) {
      const buf = await storage.get(report.storageKey);
      return new NextResponse(new Uint8Array(buf), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Length": String(buf.length),
          "Content-Disposition": `attachment; filename="${encodeURIComponent(report.fileName)}"`,
          "Cache-Control": "private, no-store",
        },
      });
    }

    // Production: redirect browser to Supabase-hosted signed URL.
    // The filename hint is embedded via Content-Disposition in the redirect response.
    return NextResponse.redirect(signedUrl, {
      status: 302,
      headers: {
        "Content-Disposition": `attachment; filename="${encodeURIComponent(report.fileName)}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}

export const dynamic = "force-dynamic";
