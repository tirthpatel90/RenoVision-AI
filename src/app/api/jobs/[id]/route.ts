// GET /api/jobs/:id — poll job status (frontend polls every ~1.5s while active)

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { parseJsonField } from "@/lib/api-helpers";
import { Errors, errorResponse } from "@/lib/errors";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const job = await db.job.findFirst({ where: { id, userId: user.id } });
    if (!job) throw Errors.notFound("Job");

    return NextResponse.json({
      job: {
        id: job.id,
        type: job.type,
        designId: job.designId,
        projectId: job.projectId,
        status: job.status,
        progress: job.progress,
        stepLabel: job.stepLabel,
        steps: parseJsonField<Array<{ label: string; status: string }>>(job.steps, []),
        error: job.error,
        result: parseJsonField<unknown>(job.resultPayload, null),
        createdAt: job.createdAt,
        updatedAt: job.updatedAt,
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}

export const dynamic = "force-dynamic";
