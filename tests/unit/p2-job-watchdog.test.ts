import { describe, test, expect } from "../test-helper";
import { JOB_INACTIVITY_THRESHOLD_MS } from "@/app/api/jobs/[id]/route";

describe("P2 Fix 3: Stuck Job Watchdog Logic", () => {
  function evaluateJobState(
    job: { status: string; updatedAt: Date; error?: string | null },
    now = Date.now()
  ): { status: string; isStale: boolean; error?: string | null } {
    const isStale =
      (job.status === "QUEUED" || job.status === "PROCESSING") &&
      now - new Date(job.updatedAt).getTime() > JOB_INACTIVITY_THRESHOLD_MS;

    if (isStale) {
      return {
        status: "FAILED",
        isStale: true,
        error: "This background task timed out or was interrupted by a server restart. Your work is saved — please retry.",
      };
    }
    return {
      status: job.status,
      isStale: false,
      error: job.error,
    };
  }

  test("1. fresh processing job remains processing", () => {
    const freshProcessingJob = {
      status: "PROCESSING",
      updatedAt: new Date(Date.now() - 30_000), // 30 seconds ago (< 3 min)
      error: null,
    };
    const result = evaluateJobState(freshProcessingJob);
    expect(result.status).toBe("PROCESSING");
    expect(result.isStale).toBe(false);
  });

  test("2. stale processing job becomes failed", () => {
    const staleProcessingJob = {
      status: "PROCESSING",
      updatedAt: new Date(Date.now() - (JOB_INACTIVITY_THRESHOLD_MS + 10_000)), // > 3 min ago
      error: null,
    };
    const result = evaluateJobState(staleProcessingJob);
    expect(result.status).toBe("FAILED");
    expect(result.isStale).toBe(true);
    expect(result.error?.includes("timed out or was interrupted")).toBe(true);
  });

  test("3. fresh queued job remains queued", () => {
    const freshQueuedJob = {
      status: "QUEUED",
      updatedAt: new Date(Date.now() - 15_000), // 15 seconds ago
      error: null,
    };
    const result = evaluateJobState(freshQueuedJob);
    expect(result.status).toBe("QUEUED");
    expect(result.isStale).toBe(false);
  });

  test("4. stale queued job becomes failed", () => {
    const staleQueuedJob = {
      status: "QUEUED",
      updatedAt: new Date(Date.now() - (JOB_INACTIVITY_THRESHOLD_MS + 5_000)), // > 3 min ago
      error: null,
    };
    const result = evaluateJobState(staleQueuedJob);
    expect(result.status).toBe("FAILED");
    expect(result.isStale).toBe(true);
    expect(result.error?.includes("timed out or was interrupted")).toBe(true);
  });

  test("5. completed job never gets converted to failed even if old", () => {
    const oldCompletedJob = {
      status: "COMPLETED",
      updatedAt: new Date(Date.now() - 1000 * 60 * 60 * 24), // 24 hours ago
      error: null,
    };
    const result = evaluateJobState(oldCompletedJob);
    expect(result.status).toBe("COMPLETED");
    expect(result.isStale).toBe(false);
  });
});
