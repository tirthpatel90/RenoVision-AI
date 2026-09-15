// POST /api/projects/:id/analyze — image quality analysis (deterministic + VLM).
// Runs synchronously (fast); saves AnalysisResult + returns report.
// GET returns the latest analysis.

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ownedProject, parseJsonField } from "@/lib/api-helpers";
import { Errors, errorResponse } from "@/lib/errors";
import { storage } from "@/lib/storage";
import { analyzeImageQuality } from "@/lib/ai/quality";
import { rateLimit, clientKey } from "@/lib/rateLimit";
import { createLogger } from "@/lib/logger";

const log = createLogger("analyze");

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const project = await ownedProject(user, id);

    const rl = rateLimit(`analyze:${user.id}`, 10, 60_000);
    if (!rl.ok) throw Errors.tooMany("You're analyzing quite fast! Please wait a few seconds between attempts.");

    const image = await db.projectImage.findFirst({
      where: { projectId: project.id, kind: "ORIGINAL" },
      orderBy: { createdAt: "desc" },
    });
    if (!image) throw Errors.badRequest("Upload a photo of your house first, then run the analysis.");

    await db.project.update({ where: { id: project.id }, data: { status: "ANALYZING" } });

    const buf = await storage.get(image.storageKey);
    const report = await analyzeImageQuality(buf, image.mimeType);

    const analysis = await db.analysisResult.create({
      data: {
        projectId: project.id,
        imageId: image.id,
        usable: report.usable,
        overallVerdict: report.verdict,
        qualityReport: JSON.stringify({ checks: report.checks, stats: report.stats }),
        detector: report.detector,
      },
    });

    await db.project.update({
      where: { id: project.id },
      data: { status: report.usable ? "ANALYZED" : "UPLOADED" },
    });

    log.info("analysis complete", { projectId: project.id, usable: report.usable });
    return NextResponse.json({
      analysis: {
        id: analysis.id,
        usable: report.usable,
        overallVerdict: report.verdict,
        qualityReport: { checks: report.checks, stats: report.stats },
        detector: report.detector,
        createdAt: analysis.createdAt,
      },
    });
  } catch (err) {
    // recover status on failure
    try {
      const { id } = await params;
      await db.project.updateMany({ where: { id, status: "ANALYZING" }, data: { status: "UPLOADED" } });
    } catch { /* ignore */ }
    return errorResponse(err);
  }
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const project = await ownedProject(user, id);
    const analysis = await db.analysisResult.findFirst({
      where: { projectId: project.id },
      orderBy: { createdAt: "desc" },
    });
    if (!analysis) return NextResponse.json({ analysis: null });
    return NextResponse.json({
      analysis: {
        id: analysis.id,
        usable: analysis.usable,
        overallVerdict: analysis.overallVerdict,
        qualityReport: parseJsonField(analysis.qualityReport, { checks: [] }),
        detector: analysis.detector,
        createdAt: analysis.createdAt,
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}

export const dynamic = "force-dynamic";
export const maxDuration = 120;
