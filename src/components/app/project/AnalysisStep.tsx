"use client";

// Step 2 — Image quality analysis. Runs deterministic + AI checks, shows a
// clear pass/warn/fail report, and gates progression on usability.

import { useState } from "react";
import { api, ApiError } from "@/lib/client/api";
import type { AnalysisDTO, ProjectDetailDTO } from "@/lib/client/types";
import { Button } from "@/components/ui/button";
import { CheckCircle2, AlertTriangle, XCircle, Loader2, ArrowRight, ScanSearch, RotateCcw } from "lucide-react";

export function AnalysisStep({
  project,
  onStep,
  refetch,
}: {
  project: ProjectDetailDTO;
  onStep: (step: string) => void;
  refetch: () => void;
}) {
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const analysis = project.analysis;
  const image = project.images.find((i) => i.kind === "ORIGINAL");

  const runAnalysis = async () => {
    setError(null);
    setRunning(true);
    try {
      await api.post(`/api/projects/${project.project.id}/analyze`);
      await refetch();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Analysis failed. Please try again.");
    } finally {
      setRunning(false);
    }
  };

  if (!image) {
    return (
      <EmptyStep
        title="No photo yet"
        text="Upload your house photo first."
        action={<Button onClick={() => onStep("upload")}>Go to upload</Button>}
      />
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      <div className="text-center">
        <h2 className="font-display text-2xl sm:text-3xl font-semibold">Photo check</h2>
        <p className="mt-2 text-muted-foreground">
          We verify resolution, focus, lighting and whether the photo shows a clear exterior — so the rest of the
          pipeline works on a solid foundation.
        </p>
      </div>

      <div className="mt-8 grid md:grid-cols-2 gap-6 items-start">
        {/* photo */}
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <img src={image.url} alt="Your house exterior" className="w-full aspect-[16/10] object-cover" />
          {analysis?.qualityReport?.stats ? (
            <dl className="grid grid-cols-3 divide-x divide-border border-t border-border text-center text-xs">
              <Stat label="Resolution" value={`${analysis.qualityReport.stats.width}×${analysis.qualityReport.stats.height}`} />
              <Stat label="Brightness" value={String(analysis.qualityReport.stats.brightness)} />
              <Stat label="Edge sharpness" value={String(analysis.qualityReport.stats.sharpness)} />
            </dl>
          ) : null}
        </div>

        {/* report */}
        <div>
          {running ? (
            <div className="rounded-xl border border-border bg-card p-8 text-center">
              <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" aria-hidden />
              <p className="mt-4 font-medium">Analyzing your home&rsquo;s exterior…</p>
              <p className="mt-1 text-sm text-muted-foreground">Checking resolution, focus, lighting and building visibility — this takes a few seconds.</p>
            </div>
          ) : analysis ? (
            <div className="rounded-xl border border-border bg-card overflow-hidden" aria-live="polite">
              <div className={`px-5 py-3.5 flex items-center gap-2.5 border-b ${analysis.usable ? "border-primary/20 bg-primary/5" : "border-destructive/20 bg-destructive/5"}`}>
                {analysis.usable ? (
                  <CheckCircle2 className="h-5 w-5 text-primary" aria-hidden />
                ) : (
                  <XCircle className="h-5 w-5 text-destructive" aria-hidden />
                )}
                <p className={`font-medium ${analysis.usable ? "text-primary" : "text-destructive"}`}>
                  {analysis.usable ? "This photo looks good" : "This photo needs a retake"}
                </p>
              </div>
              <ul className="divide-y divide-border/70">
                {analysis.qualityReport.checks.map((c) => (
                  <li key={c.id} className="flex items-start gap-3 px-5 py-3">
                    <span className="mt-0.5 shrink-0" aria-hidden>
                      {c.status === "pass" ? (
                        <CheckCircle2 className="h-4 w-4 text-primary" />
                      ) : c.status === "warn" ? (
                        <AlertTriangle className="h-4 w-4 text-amber-600" />
                      ) : (
                        <XCircle className="h-4 w-4 text-destructive" />
                      )}
                    </span>
                    <div>
                      <p className="text-sm font-medium">{c.label}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground leading-relaxed">{c.detail}</p>
                    </div>
                    <span className="sr-only">{c.status === "pass" ? "Passed" : c.status === "warn" ? "Warning" : "Failed"}</span>
                  </li>
                ))}
              </ul>
              {analysis.overallVerdict ? (
                <p className="px-5 py-3 border-t border-border/70 text-xs text-muted-foreground bg-secondary/30">
                  {analysis.overallVerdict}
                </p>
              ) : null}
            </div>
          ) : (
            <div className="rounded-xl border border-border bg-card p-8 text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <ScanSearch className="h-6 w-6" aria-hidden />
              </span>
              <p className="mt-4 font-medium">Ready when you are</p>
              <p className="mt-1 text-sm text-muted-foreground">Run the photo check to validate your photo before detection.</p>
              <Button className="mt-5" onClick={runAnalysis}>
                Analyze photo
              </Button>
            </div>
          )}

          {error ? (
            <div className="mt-4 rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3" role="alert">
              <p className="text-sm text-destructive">{error}</p>
              <Button variant="outline" size="sm" className="mt-3" onClick={runAnalysis}>Try again</Button>
            </div>
          ) : null}

          {analysis && !running ? (
            <div className="mt-5 flex flex-wrap gap-2.5">
              {analysis.usable ? (
                <Button onClick={() => onStep("regions")}>
                  Continue to region map <ArrowRight className="h-4 w-4 ml-1.5" aria-hidden />
                </Button>
              ) : null}
              <Button variant={analysis.usable ? "outline" : "default"} onClick={() => onStep("upload")}>
                <RotateCcw className="h-4 w-4 mr-1.5" aria-hidden /> Upload another photo
              </Button>
              <Button variant="ghost" onClick={runAnalysis} disabled={running}>
                Re-run analysis
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="py-2.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 font-medium tabular-nums">{value}</dd>
    </div>
  );
}

export function EmptyStep({ title, text, action }: { title: string; text: string; action?: React.ReactNode }) {
  return (
    <div className="max-w-md mx-auto mt-16 rounded-xl border border-dashed border-border bg-card/50 p-10 text-center">
      <h2 className="font-display text-xl font-semibold">{title}</h2>
      <p className="mt-2 text-sm text-muted-foreground">{text}</p>
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </div>
  );
}
