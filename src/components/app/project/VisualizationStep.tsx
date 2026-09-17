"use client";

// Step 5 — AI visualization: structure-preserved redesign of the actual house.
// Job-based (QUEUED→PROCESSING→COMPLETED/FAILED) with live step progress,
// before/after slider + side-by-side, design-vs-design compare, version history.

import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/client/api";
import type { DesignDTO, JobDTO, ProjectDetailDTO } from "@/lib/client/types";
import { formatINR } from "@/lib/client/format";
import { BeforeAfterSlider } from "../BeforeAfterSlider";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Sparkles, Loader2, Check, Circle, ArrowRight, RotateCcw, AlertTriangle, History,
  Columns2, SlidersHorizontal, Star, ChevronRight,
} from "lucide-react";

export function VisualizationStep({
  project,
  onStep,
  refetch,
}: {
  project: ProjectDetailDTO;
  onStep: (step: string) => void;
  refetch: () => Promise<unknown> | void;
}) {
  const [activeDesignId, setActiveDesignId] = useState<string>(
    project.designs.find((d) => d.isPreferred)?.id ?? project.designs[0]?.id ?? ""
  );
  const design = project.designs.find((d) => d.id === activeDesignId) ?? project.designs[0] ?? null;
  const [jobId, setJobId] = useState<string | null>(null);
  const [job, setJob] = useState<JobDTO | null>(null);
  const [isStarting, setIsStarting] = useState(false); // true between click and first poll response
  const [isGenerating, setIsGenerating] = useState(false); // true from click until the newly generated image is decoded & ready
  const [isPreloadingImage, setIsPreloadingImage] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [compareMode, setCompareMode] = useState<"slider" | "side">("side");
  const [compareWith, setCompareWith] = useState<string>("original");
  const [versionsOpen, setVersionsOpen] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const original = project.images.find((i) => i.kind === "ORIGINAL");

  const stopPolling = () => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  // poll active job
  useEffect(() => {
    if (!jobId) return;
    const startTime = Date.now();
    let isMounted = true;

    const poll = async () => {
      try {
        const res = await api.get<{ job: JobDTO }>(`/api/jobs/${jobId}`);
        if (!isMounted) return;

        if (res.job.status === "COMPLETED") {
          stopPolling();
          setIsStarting(false);
          setIsPreloadingImage(true);
          // Show all steps completed so UI shows 100% done
          const completedJob = {
            ...res.job,
            steps: (res.job.steps ?? []).map((s) => ({ ...s, status: "done" })),
          };
          setJob(completedJob);

          // 1. Refetch project to get fresh generatedImages & design state
          const refetchRes = (await refetch()) as { data?: ProjectDetailDTO } | undefined;

          // 2. Identify the new image URL
          const updatedDesign = refetchRes?.data?.designs?.find((d) => d.id === design?.id);
          const newImgUrl =
            updatedDesign?.generatedImage?.url ??
            refetchRes?.data?.generatedImages?.filter((g) => g.designId === design?.id).pop()?.url ??
            (res.job.result && typeof res.job.result === "object" && "imageId" in res.job.result
              ? `/api/files/${(res.job.result as { imageId: string }).imageId}`
              : null);

          // 3. Preload the new image into browser cache so it displays instantly when loading UI closes
          if (newImgUrl && typeof window !== "undefined") {
            await Promise.race([
              new Promise<void>((resolve) => {
                const img = new window.Image();
                img.src = newImgUrl;
                if (img.complete) resolve();
                else {
                  img.onload = () => resolve();
                  img.onerror = () => resolve();
                }
              }),
              new Promise<void>((resolve) => setTimeout(resolve, 4000)),
            ]);
          }

          if (isMounted) {
            setIsPreloadingImage(false);
            setIsGenerating(false);
            setCompareMode("side");
            setError(null);
          }
        } else if (res.job.status === "FAILED") {
          stopPolling();
          setIsStarting(false);
          setIsPreloadingImage(false);
          setIsGenerating(false);
          setJob(res.job);
          setError(res.job.error ?? "Generation failed. Your design is safe — please retry.");
        } else {
          // QUEUED or PROCESSING
          setJob(res.job);
          setIsStarting(false);
          if (Date.now() - startTime > 90_000) {
            stopPolling();
            setIsStarting(false);
            setIsPreloadingImage(false);
            setIsGenerating(false);
            setError("Generation took longer than expected. Your design choices are safe — please retry.");
          }
        }
      } catch {
        /* transient poll errors ignored */
      }
    };

    pollRef.current = setInterval(poll, 500);
    poll();
    return () => {
      isMounted = false;
      stopPolling();
    };
  }, [jobId, design?.id, refetch]);

  const generate = async () => {
    if (!design) return;
    setError(null);
    setIsGenerating(true);
    setIsStarting(true);
    setIsPreloadingImage(false);
    setJob(null);
    setJobId(null);
    try {
      const res = await api.post<{ jobId: string }>(`/api/designs/${design.id}/generate`);
      setJobId(res.jobId);
    } catch (err) {
      setIsGenerating(false);
      setIsStarting(false);
      setIsPreloadingImage(false);
      setError(err instanceof ApiError ? err.message : "Couldn't start generation. Please try again.");
    }
  };

  if (project.designs.length === 0 || !design) {
    return (
      <div className="max-w-md mx-auto mt-16 rounded-xl border border-dashed border-border bg-card/50 p-10 text-center">
        <h2 className="font-display text-xl font-semibold">No design concepts</h2>
        <p className="mt-2 text-sm text-muted-foreground">Create a design and assign materials first.</p>
        <Button className="mt-5" onClick={() => onStep("design")}>Go to design studio</Button>
      </div>
    );
  }

  // busy = starting (API call in flight) OR actively generating OR job in progress
  const busy = isGenerating || isStarting || (job != null && (job.status === "QUEUED" || job.status === "PROCESSING"));
  const generated = design.generatedImage ?? project.generatedImages.filter((g) => g.designId === design.id).pop() ?? null;
  const compareImage =
    compareWith === "original"
      ? { src: original?.url ?? "", label: "Original" }
      : project.designs.find((d) => d.id === compareWith)?.generatedImage
        ? { src: project.designs.find((d) => d.id === compareWith)!.generatedImage!.url, label: project.designs.find((d) => d.id === compareWith)!.name }
        : null;

  return (
    <div>
      {/* header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold">Visualize the renovation</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            The AI repaints and re-clads <strong>your actual house</strong> — structure, windows and roofline preserved.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select
            value={design.id}
            onValueChange={(v) => {
              setActiveDesignId(v);
              setJobId(null);
              setJob(null);
              setIsGenerating(false);
              setIsStarting(false);
              setIsPreloadingImage(false);
            }}
          >
            <SelectTrigger className="w-[220px]" aria-label="Active design"><SelectValue /></SelectTrigger>
            <SelectContent>
              {project.designs.map((d) => (
                <SelectItem key={d.id} value={d.id}>
                  {d.isPreferred ? "★ " : ""}{d.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {design.versions.length > 0 ? (
            <Button variant="outline" size="sm" onClick={() => setVersionsOpen((v) => !v)} aria-expanded={versionsOpen}>
              <History className="h-4 w-4 mr-1.5" aria-hidden /> Versions ({design.versions.length})
            </Button>
          ) : null}
        </div>
      </div>

      {/* generation card */}
      <div className="mt-5 rounded-xl border border-border bg-card p-5">
        {busy ? (
          <div aria-live="polite" role="status">
            {/* Header row */}
            <div className="flex items-center gap-3 mb-4">
              <div className="relative">
                <div className="h-10 w-10 rounded-full border-2 border-primary/20 flex items-center justify-center">
                  <Loader2 className="h-5 w-5 animate-spin text-primary" aria-hidden />
                </div>
                <span className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full bg-primary animate-pulse" />
              </div>
              <div>
                <p className="font-semibold text-foreground">
                  {isStarting
                    ? "Starting generation…"
                    : isPreloadingImage
                      ? "Visualization ready — displaying image…"
                      : (job?.stepLabel ?? "Queued…")}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {isStarting
                    ? "Sending your design to the engine — this will take a moment."
                    : isPreloadingImage
                      ? "Rendering your renovated home with structure, windows, and roofline preserved."
                      : "Generating a structure-preserved visualization — usually 15–30 seconds. You can keep this page open."}
                </p>
              </div>
            </div>

            {/* Progress steps */}
            <ol className="grid sm:grid-cols-3 gap-2">
              {isStarting || !job?.steps?.length ? (
                // Skeleton steps while starting
                Array.from({ length: 3 }).map((_, i) => (
                  <li key={i} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2.5">
                    <span className="h-3 w-3 rounded-full bg-muted animate-pulse shrink-0" />
                    <span className="h-2.5 w-20 rounded bg-muted animate-pulse" style={{ animationDelay: `${i * 100}ms` }} />
                  </li>
                ))
              ) : (
                (job?.steps ?? []).map((s) => (
                  <li
                    key={s.label}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-xs transition-all ${
                      s.status === "done"
                        ? "border-primary/30 bg-primary/5 text-primary"
                        : s.status === "active"
                          ? "border-primary bg-primary/10 text-foreground shadow-sm"
                          : "border-border text-muted-foreground"
                    }`}
                  >
                    {s.status === "done" ? (
                      <Check className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    ) : s.status === "active" ? (
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden />
                    ) : (
                      <Circle className="h-3 w-3 shrink-0 opacity-30" aria-hidden />
                    )}
                    {s.label}
                  </li>
                ))
              )}
            </ol>

            {/* Pulsing image placeholder */}
            <div className="mt-4 rounded-xl border border-dashed border-primary/30 bg-primary/[0.03] overflow-hidden" style={{ aspectRatio: "16/9" }}>
              <div className="h-full w-full flex flex-col items-center justify-center gap-3">
                <div className="relative">
                  <Sparkles className="h-8 w-8 text-primary/40 animate-pulse" />
                </div>
                <div className="text-center space-y-1.5">
                  <p className="text-sm font-medium text-muted-foreground">
                    {isPreloadingImage ? "Rendering high-resolution visualization…" : "AI is compositing your design…"}
                  </p>
                  <div className="flex gap-1.5 justify-center">
                    {[0, 150, 300].map((delay) => (
                      <span key={delay} className="h-1.5 w-1.5 rounded-full bg-primary/50 animate-bounce" style={{ animationDelay: `${delay}ms` }} />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm text-muted-foreground">
              {design.assignments.length === 0 ? (
                "This design has no material assignments yet."
              ) : generated ? (
                <>Last generated <span className="text-foreground font-medium">v{Math.max(1, design.version - 1)}</span> · {design.assignments.length} materials applied. Regenerate to apply new changes.</>
              ) : (
                <>{design.assignments.length} material assignment{design.assignments.length > 1 ? "s" : ""} ready — generate to see the result.</>
              )}
            </div>
            <Button onClick={generate} disabled={design.assignments.length === 0}>
              <Sparkles className="h-4 w-4 mr-1.5" aria-hidden />
              {generated ? "Regenerate visualization" : "Generate visualization"}
            </Button>
          </div>
        )}

        {error ? (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3" role="alert">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden />
            <div className="text-sm">
              <p className="text-destructive">{error}</p>
              <div className="mt-2 flex gap-2">
                <Button size="sm" variant="outline" onClick={generate}>
                  <RotateCcw className="h-3.5 w-3.5 mr-1.5" aria-hidden /> Retry
                </Button>
                <Button size="sm" variant="ghost" onClick={() => onStep("design")}>Adjust materials</Button>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* version history */}
      {versionsOpen && design.versions.length > 0 ? (
        <div className="mt-4 rounded-xl border border-border bg-card overflow-hidden">
          <div className="px-4 py-3 border-b border-border flex items-center justify-between">
            <h3 className="text-sm font-semibold">Design versions</h3>
            <p className="text-xs text-muted-foreground">Restore loads that version&rsquo;s material assignments (current state is backed up first)</p>
          </div>
          <ul className="divide-y divide-border/70">
            {design.versions.map((v) => {
              const img = project.generatedImages.find((g) => g.id === v.imageId);
              return (
                <li key={v.id} className="flex items-center gap-4 px-4 py-3">
                  {img ? (
                    <img src={img.url} alt={`Version ${v.version} visualization`} className="h-14 w-20 rounded-md object-cover border border-border" />
                  ) : (
                    <div className="h-14 w-20 rounded-md bg-muted flex items-center justify-center text-muted-foreground text-xs">no image</div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium">Version {v.version}</p>
                    <p className="text-xs text-muted-foreground truncate">{v.note ?? "Snapshot"}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      try {
                        await api.post(`/api/designs/${design.id}/versions/${v.id}/restore`);
                        await refetch();
                        setError(null);
                      } catch (err) {
                        setError(err instanceof ApiError ? err.message : "Restore failed.");
                      }
                    }}
                  >
                    <History className="h-3.5 w-3.5 mr-1.5" aria-hidden /> Restore
                  </Button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {/* comparison */}
      {generated && original ? (
        <div className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h3 className="font-display text-lg font-semibold">Before / after</h3>
            <div className="flex items-center gap-2">
              {project.designs.filter((d) => d.id !== design.id && d.generatedImage).length > 0 ? (
                <Select value={compareWith} onValueChange={setCompareWith}>
                  <SelectTrigger className="w-[200px]" aria-label="Compare against">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="original">Original photo</SelectItem>
                    {project.designs
                      .filter((d) => d.id !== design.id && d.generatedImage)
                      .map((d) => (
                        <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              ) : null}
              <div className="flex rounded-lg border border-border overflow-hidden" role="tablist" aria-label="Comparison mode">
                <button
                  role="tab"
                  aria-selected={compareMode === "slider"}
                  onClick={() => setCompareMode("slider")}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium ${compareMode === "slider" ? "bg-primary text-primary-foreground" : "hover:bg-secondary"}`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden /> Slider
                </button>
                <button
                  role="tab"
                  aria-selected={compareMode === "side"}
                  onClick={() => setCompareMode("side")}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium ${compareMode === "side" ? "bg-primary text-primary-foreground" : "hover:bg-secondary"}`}
                >
                  <Columns2 className="h-3.5 w-3.5" aria-hidden /> Side by side
                </button>
              </div>
            </div>
          </div>

          {compareMode === "slider" && compareImage ? (
            <BeforeAfterSlider
              beforeSrc={compareImage.src}
              afterSrc={generated.url}
              beforeLabel={compareImage.label}
              afterLabel={design.name}
              className="aspect-[16/10] ring-1 ring-border"
            />
          ) : compareMode === "slider" ? (
            <BeforeAfterSlider
              beforeSrc={original.url}
              afterSrc={generated.url}
              beforeLabel="Original"
              afterLabel={design.name}
              className="aspect-[16/10] ring-1 ring-border"
            />
          ) : (
            <div className="grid sm:grid-cols-2 gap-4">
              <figure className="rounded-xl border border-border bg-card overflow-hidden">
                <img src={original.url} alt="Original house" className="w-full aspect-[16/10] object-cover" />
                <figcaption className="px-4 py-2.5 text-sm font-medium border-t border-border">Original</figcaption>
              </figure>
              <figure className="rounded-xl border border-primary/40 bg-card overflow-hidden">
                <img src={generated.url} alt={`Renovated — ${design.name}`} className="w-full aspect-[16/10] object-cover" />
                <figcaption className="px-4 py-2.5 text-sm font-medium border-t border-primary/40 flex items-center gap-2">
                  {design.name}
                  {design.isPreferred ? <Star className="h-3.5 w-3.5 fill-primary text-primary" aria-hidden /> : null}
                </figcaption>
              </figure>
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {project.designs.length > 1 ? <DesignCompareCards project={project} /> : null}
            </div>
            <div className="flex gap-2.5">
              {!design.isPreferred ? (
                <Button
                  variant="outline"
                  onClick={async () => {
                    await api.post(`/api/designs/${design.id}/preferred`);
                    await refetch();
                  }}
                >
                  <Star className="h-4 w-4 mr-1.5" aria-hidden /> Save as preferred
                </Button>
              ) : (
                <Badge className="h-9 px-3"><Star className="h-3.5 w-3.5 mr-1.5 fill-current" aria-hidden /> Preferred design</Badge>
              )}
              <Button onClick={() => onStep("measure")}>
                Continue to measurements <ArrowRight className="h-4 w-4 ml-1.5" aria-hidden />
              </Button>
            </div>
          </div>
        </div>
      ) : (
        !busy && (
          <div className="mt-6 rounded-xl border border-dashed border-border bg-card/50 p-10 text-center text-sm text-muted-foreground">
            Your visualization will appear here with a before/after comparison slider.
          </div>
        )
      )}
    </div>
  );
}

function DesignCompareCards({ project }: { project: ProjectDetailDTO }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <Columns2 className="h-4 w-4 mr-1.5" aria-hidden /> Compare all designs
        <ChevronRight className={`h-4 w-4 ml-1 transition-transform ${open ? "rotate-90" : ""}`} aria-hidden />
      </Button>
      {open ? (
        <div className="mt-4 w-full grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {project.designs.map((d) => (
            <div key={d.id} className={`rounded-xl border bg-card overflow-hidden ${d.isPreferred ? "border-primary/50" : "border-border"}`}>
              {d.generatedImage ? (
                <img src={d.generatedImage.url} alt={`${d.name} visualization`} className="w-full aspect-[16/10] object-cover" />
              ) : (
                <div className="w-full aspect-[16/10] bg-muted flex items-center justify-center text-muted-foreground text-xs">Not generated yet</div>
              )}
              <div className="p-3">
                <p className="text-sm font-medium truncate">{d.name} {d.isPreferred ? "★" : ""}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {d.estimate ? `≈ ${formatINR(d.estimate.grandTotal)}` : `${d.assignments.length} materials assigned`}
                </p>
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </>
  );
}
