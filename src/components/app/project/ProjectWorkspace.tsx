"use client";

// ProjectWorkspace — the 8-step guided workflow:
// upload → analyze → regions → design → visualize → measure → estimate → report.
// Loads the full project state and passes it to steps; steps mutate via API
// and invalidate the query (single source of truth = backend).

import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAppStore } from "@/lib/client/store";
import { api } from "@/lib/client/api";
import type { ProjectDetailDTO, MaterialDTO } from "@/lib/client/types";
import { WIZARD_STEPS } from "@/lib/client/format";
import { Button } from "@/components/ui/button";
import { Home, LogOut, Loader2, ChevronLeft, Check } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { UploadStep } from "./UploadStep";
import { AnalysisStep } from "./AnalysisStep";
import { RegionEditorStep } from "./RegionEditorStep";
import { DesignStudioStep } from "./DesignStudioStep";
import { VisualizationStep } from "./VisualizationStep";
import { MeasurementsStep } from "./MeasurementsStep";
import { EstimateStep } from "./EstimateStep";

export function ProjectWorkspace({
  projectId,
  initialStep,
  onLogout,
}: {
  projectId: string;
  initialStep?: string;
  onLogout: () => void;
}) {
  const { navigate } = useAppStore();
  const queryClient = useQueryClient();

  // Pre-warm the materials catalog in background so Design Studio opens instantly
  useEffect(() => {
    queryClient.prefetchQuery({
      queryKey: ["materials"],
      queryFn: () => api.get<{ materials: MaterialDTO[] }>("/api/materials"),
      staleTime: 5 * 60 * 1000,
    });
  }, [queryClient]);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => api.get<ProjectDetailDTO>(`/api/projects/${projectId}`),
    staleTime: 30_000, // 30s — project changes only after explicit user actions (which call refetch())
    retry: 1,
  });

  const step = (initialStep && WIZARD_STEPS.some((s) => s.key === initialStep) ? initialStep : "upload") as string;

  // step navigation via the store (hash router syncs back/forward)
  const goto = (s: string) => {
    navigate({ name: "project", projectId, step: s });
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center" role="status" aria-label="Loading project">
        <Loader2 className="h-7 w-7 animate-spin text-primary" aria-hidden />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="max-w-md text-center">
          <h1 className="font-display text-2xl font-semibold">We couldn&rsquo;t open this project</h1>
          <p className="mt-2 text-muted-foreground text-sm">
            {error instanceof Error ? error.message : "It may have been deleted or belongs to another account."}
          </p>
          <Button className="mt-5" onClick={() => navigate({ name: "dashboard" })}>
            <ChevronLeft className="h-4 w-4 mr-1.5" aria-hidden /> Back to dashboard
          </Button>
        </div>
      </div>
    );
  }

  const stepIndex = WIZARD_STEPS.findIndex((s) => s.key === step);
  const maxReached = maxStepIndex(data);

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* top bar */}
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/90 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-3 sm:px-6">
          <div className="h-14 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => navigate({ name: "dashboard" })}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground"
                aria-label="Back to dashboard"
              >
                <Home className="h-4 w-4" aria-hidden />
              </button>
              <div className="min-w-0">
                <h1 className="font-display text-base font-semibold truncate" title={data.project.name}>
                  {data.project.name}
                </h1>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <ThemeToggle />
              <Button variant="ghost" size="sm" onClick={onLogout} aria-label="Sign out">
                <LogOut className="h-4 w-4" aria-hidden />
                <span className="hidden sm:inline ml-1.5">Sign out</span>
              </Button>
            </div>
          </div>
          {/* stepper */}
          <nav className="flex items-center gap-1 overflow-x-auto scrollbar-thin pb-2 -mx-1 px-1" aria-label="Workflow steps">
            {WIZARD_STEPS.map((s, i) => {
              const state = i < stepIndex ? "done" : i === stepIndex ? "current" : i <= maxReached + 1 ? "reachable" : "locked";
              return (
                <button
                  key={s.key}
                  onClick={() => (i <= maxReached + 1 ? goto(s.key) : undefined)}
                  disabled={state === "locked"}
                  aria-current={state === "current" ? "step" : undefined}
                  className={`flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                    state === "current"
                      ? "bg-primary text-primary-foreground"
                      : state === "done"
                        ? "bg-primary/10 text-primary hover:bg-primary/20"
                        : state === "reachable"
                          ? "text-muted-foreground hover:bg-secondary"
                          : "text-muted-foreground/40 cursor-not-allowed"
                  }`}
                  title={s.hint}
                >
                  {state === "done" ? <Check className="h-3 w-3" aria-hidden /> : <span className="text-[10px] opacity-70">{i + 1}</span>}
                  {s.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-7xl px-3 sm:px-6 py-6">
        {step === "upload" ? <UploadStep project={data} onStep={goto} refetch={refetch} /> : null}
        {step === "analyze" ? <AnalysisStep project={data} onStep={goto} refetch={refetch} /> : null}
        {step === "regions" ? <RegionEditorStep project={data} onStep={goto} refetch={refetch} /> : null}
        {step === "design" ? <DesignStudioStep project={data} onStep={goto} refetch={refetch} /> : null}
        {step === "visualize" ? <VisualizationStep project={data} onStep={goto} refetch={refetch} /> : null}
        {step === "measure" ? <MeasurementsStep project={data} onStep={goto} refetch={refetch} /> : null}
        {step === "estimate" ? <EstimateStep project={data} onStep={goto} refetch={refetch} /> : null}
        {step === "report" ? <EstimateStep project={data} onStep={goto} refetch={refetch} initialTab="report" /> : null}
      </main>

      <footer className="mt-auto border-t border-border">
        <div className="mx-auto max-w-7xl px-4 py-3 text-center text-xs text-muted-foreground">
          Estimates are advisory — verify with local suppliers and contractors. Measurements are visual approximations.
        </div>
      </footer>
    </div>
  );
}

/** Which steps has the user unlocked (derived from actual project state)? */
function maxStepIndex(p: ProjectDetailDTO): number {
  const has = {
    upload: p.images.length > 0,
    analyze: Boolean(p.analysis),
    regions: p.regions.length > 0,
    design: p.designs.length > 0 && p.designs.some((d) => d.assignments.length > 0),
    visualize: p.designs.some((d) => d.generatedImage != null),
    measure: p.designs.some((d) => d.estimate != null),
    estimate: p.designs.some((d) => d.estimate != null),
  };
  const keys = WIZARD_STEPS.map((s) => s.key);
  let max = 0;
  keys.forEach((k, i) => {
    if (has[k as keyof typeof has]) max = Math.max(max, i);
  });
  return max;
}
