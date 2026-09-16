// Job runner: DB-persisted async job orchestration for long-running AI operations.
// States: QUEUED → PROCESSING → COMPLETED | FAILED. The frontend polls
// GET /api/jobs/:id for progress steps.
//
// NOTE (deployment): jobs run in-process next to the API server. In a serverless
// deployment, move `runJob` behind a real queue (BullMQ / SQS) — the DB schema
// already models the state machine, so only the trigger changes.

import { db } from "../db";
import { createLogger } from "../logger";

const log = createLogger("jobs");

export interface JobStep {
  label: string;
  status: "pending" | "active" | "done";
}

export const DEFAULT_VISUALIZATION_STEPS: JobStep[] = [
  { label: "Analyzing your home's exterior", status: "pending" },
  { label: "Preparing surface map", status: "pending" },
  { label: "Applying materials", status: "pending" },
  { label: "Generating visualization", status: "pending" },
  { label: "Finalizing image", status: "pending" },
];

export async function createJob(opts: {
  projectId: string;
  userId: string;
  type: string;
  designId?: string | null;
  idempotencyKey?: string;
  steps: JobStep[];
}): Promise<string> {
  // idempotency: if an identical job for the same design is QUEUED/PROCESSING, reuse it
  if (opts.designId && opts.idempotencyKey) {
    const existing = await db.job.findFirst({
      where: {
        designId: opts.designId,
        idempotencyKey: opts.idempotencyKey,
        status: { in: ["QUEUED", "PROCESSING"] },
      },
    });
    if (existing) return existing.id;
  }
  const job = await db.job.create({
    data: {
      projectId: opts.projectId,
      userId: opts.userId,
      type: opts.type,
      designId: opts.designId ?? null,
      idempotencyKey: opts.idempotencyKey,
      status: "QUEUED",
      progress: 0,
      steps: JSON.stringify(opts.steps),
    },
  });
  return job.id;
}

export interface JobPatch {
  status?: "QUEUED" | "PROCESSING" | "COMPLETED" | "FAILED";
  progress?: number;
  stepLabel?: string;
  steps?: JobStep[];
  error?: string;
  resultPayload?: unknown;
}

export async function updateJob(jobId: string, patch: JobPatch) {
  const data: Record<string, unknown> = {};
  if (patch.status !== undefined) data.status = patch.status;
  if (patch.progress !== undefined) data.progress = patch.progress;
  if (patch.stepLabel !== undefined) data.stepLabel = patch.stepLabel;
  if (patch.error !== undefined) data.error = patch.error;
  if (patch.steps !== undefined) data.steps = JSON.stringify(patch.steps);
  if (patch.resultPayload !== undefined) data.resultPayload = JSON.stringify(patch.resultPayload);
  await db.job.update({ where: { id: jobId }, data });
}

/** Execution wrapper: marks job steps as it runs; always reaches a terminal state. Returns Promise for serverless lifecycle management. */
export function runJob(jobId: string, task: (ctx: JobContext) => Promise<unknown>): Promise<void> {
  let cachedSteps: JobStep[] | null = null;
  let isFirstStep = true;

  const ctx: JobContext = {
    async begin() {
      // No-op: merged into first step() call to save a DB write
    },
    async step(label: string, fn: () => Promise<void>) {
      if (!cachedSteps) {
        const job = await db.job.findUnique({ where: { id: jobId } });
        cachedSteps = job?.steps ? JSON.parse(job.steps) : [];
      }
      const steps = cachedSteps || [];
      const idx = steps.findIndex((s) => s.label === label);
      const next = steps.map((s, i) =>
        i < 0 ? s : i === idx ? { ...s, status: "active" as const } : s
      );
      if (idx === -1) next.push({ label, status: "active" });
      cachedSteps = next;

      // Merge begin() into first step to save a DB round-trip
      if (isFirstStep) {
        isFirstStep = false;
        await updateJob(jobId, { status: "PROCESSING", progress: 5, stepLabel: label, steps: next });
      } else {
        await updateJob(jobId, { stepLabel: label, steps: next });
      }

      await fn();

      const done = next.map((s) => (s.label === label ? { ...s, status: "done" as const } : s));
      cachedSteps = done;
      const progress = Math.round(((done.filter((s) => s.status === "done").length) / Math.max(done.length, 1)) * 100);
      await updateJob(jobId, { steps: done, progress });
    },
  };

  return (async () => {
    try {
      await ctx.begin();
      const result = await task(ctx);
      await updateJob(jobId, { status: "COMPLETED", progress: 100, resultPayload: result ?? null });
    } catch (err) {
      const message =
        err instanceof Error && "userMessage" in err
          ? (err as { userMessage: string }).userMessage
          : err instanceof Error
            ? err.message
            : "Something went wrong while processing. Your work is saved — please retry.";
      log.error(`job ${jobId} failed`, { err: err instanceof Error ? err.message : String(err) });
      await updateJob(jobId, { status: "FAILED", error: message }).catch(() => undefined);

      // Clean up any dangling GENERATING status
      try {
        const jobRecord = await db.job.findUnique({ where: { id: jobId }, select: { designId: true, projectId: true } });
        if (jobRecord?.designId) {
          await db.design.updateMany({ where: { id: jobRecord.designId, status: "GENERATING" }, data: { status: "FAILED" } }).catch(() => undefined);
        }
        if (jobRecord?.projectId) {
          await db.project.updateMany({ where: { id: jobRecord.projectId, status: "GENERATING" }, data: { status: "FAILED" } }).catch(() => undefined);
        }
      } catch {
        /* ignore DB cleanup errors */
      }
    }
  })();
}

export interface JobContext {
  begin(): Promise<void>;
  step(label: string, fn: () => Promise<void>): Promise<void>;
}
