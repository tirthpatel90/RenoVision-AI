// GET /api/reports/:id — download the PDF (authorized to owner only)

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
    const buf = await storage.get(report.storageKey);
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Length": String(buf.length),
        "Content-Disposition": `attachment; filename="${encodeURIComponent(report.fileName)}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}

export const dynamic = "force-dynamic";
