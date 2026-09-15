// GET /api/jobs/:id — poll job status (frontend polls every ~1.5s while active)

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { parseJsonField } from "@/lib/api-helpers";
import { Errors, errorResponse } from "@/lib/errors";

// Explicit watchdog timeout: jobs inactive (no progress updates) for > 3 minutes
// are treated as stalled (e.g. server restart or network drop) and transitioned to FAILED.
export const JOB_INACTIVITY_THRESHOLD_MS = 3 * 60 * 1000;

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const job = await db.job.findFirst({ where: { id, userId: user.id } });
    if (!job) throw Errors.notFound("Job");

    let currentJob = job;
    const now = Date.now();
    const isStale =
      (job.status === "QUEUED" || job.status === "PROCESSING") &&
      now - new Date(job.updatedAt).getTime() > JOB_INACTIVITY_THRESHOLD_MS;

    if (isStale) {
      currentJob = await db.job.update({
        where: { id: job.id },
        data: {
          status: "FAILED",
          error: "This background task timed out or was interrupted by a server restart. Your work is saved — please retry.",
        },
      });

      // Clear any stuck GENERATING status on the design and project
      if (job.designId) {
        await db.design.updateMany({
          where: { id: job.designId, status: "GENERATING" },
          data: { status: "FAILED" },
        }).catch(() => undefined);
      }
      if (job.projectId) {
        await db.project.updateMany({
          where: { id: job.projectId, status: "GENERATING" },
          data: { status: "FAILED" },
        }).catch(() => undefined);
      }
    }

    return NextResponse.json({
      job: {
        id: currentJob.id,
        type: currentJob.type,
        designId: currentJob.designId,
        projectId: currentJob.projectId,
        status: currentJob.status,
        progress: currentJob.progress,
        stepLabel: currentJob.stepLabel,
        steps: parseJsonField<Array<{ label: string; status: string }>>(currentJob.steps, []),
        error: currentJob.error,
        result: parseJsonField<unknown>(currentJob.resultPayload, null),
        createdAt: currentJob.createdAt,
        updatedAt: currentJob.updatedAt,
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}

export const dynamic = "force-dynamic";
