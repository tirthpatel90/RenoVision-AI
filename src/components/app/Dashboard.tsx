"use client";

// Dashboard — Rebuilt PropTech Home Screen Studio.
// Persistent desktop sidebar rail + mobile top bar, Vanta DOTS studio banner,
// Anime.js live portfolio counters, GSAP card staggers, Grid/Table switcher,
// 8-step visual pipeline indicators, and Anime.js drafted CAD empty state.

import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import gsap from "gsap";
import { useAppStore } from "@/lib/client/store";
import { api } from "@/lib/client/api";
import type { ProjectSummaryDTO } from "@/lib/client/types";
import {
  formatINRShort,
  timeAgo,
  PROJECT_STATUS_LABELS,
  statusToStep,
  WIZARD_STEPS,
} from "@/lib/client/format";
import { VantaBackdrop } from "@/components/VantaBackdrop";
import { AnimeCounter } from "@/components/AnimeCounter";
import { ArchitecturalBlueprintSvg } from "@/components/ArchitecturalBlueprintSvg";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Home,
  Plus,
  MoreVertical,
  FolderOpen,
  Pencil,
  Copy,
  Trash2,
  Loader2,
  Clock,
  PencilRuler,
  LogOut,
  LayoutGrid,
  List,
  Search,
  ArrowUpRight,
  Compass,
  FolderKanban,
  IndianRupee,
  CheckCircle2,
  Layers,
  ExternalLink,
} from "lucide-react";

type Filter = "all" | "drafts" | "completed";
type SortBy = "updated" | "budget" | "name";
type ViewMode = "grid" | "list";

export function Dashboard({ onLogout }: { onLogout: () => void }) {
  const { user, navigate } = useAppStore();
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProjectSummaryDTO | null>(null);
  const [renameTarget, setRenameTarget] = useState<ProjectSummaryDTO | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortBy>("updated");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");

  const pageRef = useRef<HTMLDivElement>(null);
  const listContainerRef = useRef<HTMLDivElement>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["projects"],
    queryFn: () => api.get<{ projects: ProjectSummaryDTO[] }>("/api/projects"),
  });

  const projects = data?.projects ?? [];

  const stats = useMemo(() => {
    const draftCount = projects.filter((p) =>
      ["DRAFT", "UPLOADED", "ANALYZING", "ANALYZED", "DESIGNING", "GENERATING", "GENERATED", "FAILED"].includes(p.status)
    ).length;
    const completedCount = projects.filter((p) => ["ESTIMATED", "COMPLETED"].includes(p.status)).length;
    const totalEstimatedBudget = projects.reduce((sum, p) => sum + (p.estimatedCost ?? 0), 0);
    return {
      totalCount: projects.length,
      draftCount,
      completedCount,
      totalEstimatedBudget,
    };
  }, [projects]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = projects.filter((p) => {
      if (filter === "drafts") {
        if (!["DRAFT", "UPLOADED", "ANALYZING", "ANALYZED", "DESIGNING", "GENERATING", "GENERATED", "FAILED"].includes(p.status)) {
          return false;
        }
      } else if (filter === "completed") {
        if (!["ESTIMATED", "COMPLETED"].includes(p.status)) return false;
      }
      if (q && !p.name.toLowerCase().includes(q)) return false;
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "budget") return (b.estimatedCost ?? -1) - (a.estimatedCost ?? -1);
      if (sortBy === "name") return a.name.localeCompare(b.name);
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  }, [projects, filter, searchQuery, sortBy]);

  const duplicateMutation = useMutation({
    mutationFn: (id: string) => api.post<{ project: { id: string } }>(`/api/projects/${id}/duplicate`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["projects"] }),
  });

  // Initial studio shell entrance
  useEffect(() => {
    const root = pageRef.current;
    if (!root) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const ctx = gsap.context(() => {
      gsap.from(".home-banner-item", {
        y: 16,
        opacity: 0,
        duration: 0.55,
        stagger: 0.07,
        ease: "power3.out",
        clearProps: "transform,opacity",
      });
    }, root);

    return () => ctx.revert();
  }, []);

  // GSAP stagger on project cards / table rows
  useEffect(() => {
    if (isLoading || !listContainerRef.current || filtered.length === 0) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const ctx = gsap.context(() => {
      gsap.from(".home-project-item", {
        y: 16,
        opacity: 0,
        duration: 0.42,
        stagger: 0.05,
        ease: "power2.out",
        clearProps: "transform,opacity",
      });
    }, listContainerRef);

    return () => ctx.revert();
  }, [isLoading, filter, sortBy, viewMode, filtered.length]);

  const navCounts: Record<Filter, number> = {
    all: stats.totalCount,
    drafts: stats.draftCount,
    completed: stats.completedCount,
  };

  return (
    <div ref={pageRef} className="min-h-screen flex flex-col lg:flex-row bg-background">
      {/* ============ PERSISTENT STARTUP SIDEBAR RAIL (Desktop) ============ */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:sticky lg:top-0 lg:h-screen border-r border-border bg-sidebar p-4 shrink-0">
        <a href="#/dashboard" className="flex items-center gap-2.5 px-2 py-1.5" aria-label="Dashboard">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Home className="h-4 w-4" aria-hidden />
          </span>
          <span className="font-display text-lg font-semibold tracking-tight">
            RenoVision<span className="text-primary"> AI</span>
          </span>
        </a>

        <Button onClick={() => setCreateOpen(true)} className="mt-5 w-full h-10 rounded-xl shadow-xs">
          <Plus className="h-4 w-4 mr-1.5" aria-hidden /> New Project
        </Button>

        <nav className="mt-6 space-y-1 flex-1" aria-label="Workspace filter views">
          <p className="px-2.5 text-xs font-medium text-muted-foreground mb-2">Projects</p>
          {(
            [
              ["all", "All projects", LayoutGrid],
              ["drafts", "In progress", Layers],
              ["completed", "Estimated plans", CheckCircle2],
            ] as Array<[Filter, string, typeof LayoutGrid]>
          ).map(([key, label, Icon]) => {
            const active = filter === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-sm transition-colors ${
                  active
                    ? "bg-card text-foreground font-medium border border-border shadow-2xs"
                    : "text-muted-foreground hover:text-foreground hover:bg-secondary/60"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className={`h-4 w-4 ${active ? "text-primary" : ""}`} aria-hidden />
                  <span>{label}</span>
                </span>
                <span className="text-xs font-mono tabular-nums text-muted-foreground">
                  {navCounts[key]}
                </span>
              </button>
            );
          })}

          <div className="pt-4 mt-4 border-t border-border/70">
            <button
              type="button"
              onClick={() => navigate({ name: "landing" })}
              className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-sm text-muted-foreground hover:text-foreground hover:bg-secondary/60 transition-colors"
            >
              <span className="flex items-center gap-2.5">
                <ExternalLink className="h-4 w-4" aria-hidden />
                <span>Product showcase</span>
              </span>
            </button>
          </div>
        </nav>

        {/* Bottom User Profile & Theme Dock */}
        <div className="pt-4 border-t border-border/70 space-y-3">
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground truncate">{user?.name ?? "Homeowner"}</p>
              <p className="text-xs text-muted-foreground truncate">{user?.email}</p>
            </div>
            <ThemeToggle />
          </div>
          <Button variant="outline" size="sm" className="w-full justify-start" onClick={onLogout}>
            <LogOut className="h-4 w-4 mr-2" aria-hidden /> Sign out
          </Button>
        </div>
      </aside>

      {/* ============ MOBILE HEADER (< lg) ============ */}
      <header className="lg:hidden sticky top-0 z-40 border-b border-border/80 bg-background/85 backdrop-blur-md">
        <div className="px-4 h-15 flex items-center justify-between gap-3">
          <a href="#/dashboard" className="flex items-center gap-2" aria-label="Dashboard">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Home className="h-4 w-4" aria-hidden />
            </span>
            <span className="font-display text-base font-semibold">
              RenoVision<span className="text-primary"> AI</span>
            </span>
          </a>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4 mr-1" aria-hidden /> New
            </Button>
            <Button variant="ghost" size="icon" onClick={onLogout} aria-label="Sign out">
              <LogOut className="h-4 w-4" aria-hidden />
            </Button>
          </div>
        </div>
      </header>

      {/* ============ MAIN HOME SCREEN CANVAS ============ */}
      <div className="flex-1 min-w-0 flex flex-col">
        <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 py-7 sm:py-9">
          {/* Vanta Dots Studio Command Banner */}
          <section className="relative rounded-2xl border border-border overflow-hidden bg-secondary/50 dark:bg-[#111216] p-6 sm:p-8 shadow-xs">
            <VantaBackdrop variant="dots" className="absolute inset-0 w-full h-full opacity-95" />
            <div
              className="absolute inset-0 pointer-events-none bg-gradient-to-r from-background/70 via-background/30 to-transparent dark:from-[#111216]/75 dark:via-[#111216]/35 dark:to-transparent"
              aria-hidden
            />

            <div className="relative z-10">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="home-banner-item">
                  <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-semibold tracking-tight text-foreground">
                    {greeting()}, {user?.name?.split(" ")[0] ?? "there"}
                  </h1>
                  <p className="mt-1.5 text-sm sm:text-base text-muted-foreground max-w-xl">
                    Review your active exterior renovation plans, update region finishes, or start from a new street photograph.
                  </p>
                </div>
                <Button onClick={() => setCreateOpen(true)} className="home-banner-item hidden sm:inline-flex h-11 px-5 rounded-xl shadow-sm">
                  <Plus className="h-4 w-4 mr-1.5" aria-hidden /> New Project
                </Button>
              </div>

              {user?.isDemo ? (
                <div className="home-banner-item mt-4 rounded-xl border border-primary/30 bg-primary/10 px-4 py-2.5 text-xs sm:text-sm text-foreground">
                  Exploring the <strong>shared demo account</strong> — edits are visible to other demo visitors.
                </div>
              ) : null}

              {/* Portfolio KPI Tiles */}
              <div className="home-banner-item mt-6 grid grid-cols-2 xl:grid-cols-4 gap-3.5">
                {[
                  {
                    icon: FolderKanban,
                    label: "Total projects",
                    value: stats.totalCount,
                    formatter: (n: number) => Math.round(n).toString(),
                  },
                  {
                    icon: Layers,
                    label: "In progress",
                    value: stats.draftCount,
                    formatter: (n: number) => Math.round(n).toString(),
                  },
                  {
                    icon: CheckCircle2,
                    label: "Estimated plans",
                    value: stats.completedCount,
                    formatter: (n: number) => Math.round(n).toString(),
                  },
                  {
                    icon: IndianRupee,
                    label: "Portfolio estimate",
                    value: stats.totalEstimatedBudget,
                    formatter: (n: number) => (n > 0 ? formatINRShort(n) : "—"),
                  },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="rounded-xl border border-border/85 bg-card/90 backdrop-blur-sm p-4 flex items-center justify-between gap-3"
                  >
                    <div>
                      <span className="text-xs text-muted-foreground block">{kpi.label}</span>
                      <span className="font-display text-2xl font-semibold tracking-tight text-foreground mt-0.5 block">
                        <AnimeCounter value={kpi.value} duration={650} formatter={kpi.formatter} />
                      </span>
                    </div>
                    <span className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <kpi.icon className="h-4 w-4" aria-hidden />
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Search, Mobile Filter Pills, Sort & Grid/Table Toggle */}
          <div className="mt-7 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {/* Mobile Filter Chips */}
            <div className="flex lg:hidden items-center gap-1.5 overflow-x-auto pb-1" role="tablist">
              {(
                [
                  ["all", "All"],
                  ["drafts", "In progress"],
                  ["completed", "Estimated"],
                ] as Array<[Filter, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  role="tab"
                  aria-selected={filter === key}
                  onClick={() => setFilter(key)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    filter === key ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"
                  }`}
                >
                  {label} ({navCounts[key]})
                </button>
              ))}
            </div>

            <div className="hidden lg:block text-sm font-medium text-foreground">
              {filter === "all"
                ? "All renovation projects"
                : filter === "drafts"
                  ? "Projects in progress"
                  : "Estimated & completed plans"}{" "}
              <span className="text-muted-foreground font-mono text-xs ml-1.5">({filtered.length})</span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 sm:w-60">
                <Search
                  className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground"
                  aria-hidden
                />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search projects..."
                  className="pl-8 h-9 text-sm"
                  aria-label="Search projects by name"
                />
              </div>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortBy)}
                aria-label="Sort projects"
                className="h-9 rounded-lg border border-input bg-card px-2.5 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="updated">Sort: Last updated</option>
                <option value="budget">Sort: Highest budget</option>
                <option value="name">Sort: Name A–Z</option>
              </select>

              {/* View Switcher */}
              <div className="inline-flex rounded-lg border border-border bg-card p-0.5" role="group" aria-label="View layout">
                <button
                  type="button"
                  onClick={() => setViewMode("grid")}
                  aria-pressed={viewMode === "grid"}
                  className={`p-1.5 rounded-md transition-colors ${
                    viewMode === "grid" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                  }`}
                  aria-label="Grid view"
                >
                  <LayoutGrid className="h-4 w-4" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  aria-pressed={viewMode === "list"}
                  className={`p-1.5 rounded-md transition-colors ${
                    viewMode === "list" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                  }`}
                  aria-label="Table view"
                >
                  <List className="h-4 w-4" aria-hidden />
                </button>
              </div>
            </div>
          </div>

          {/* Projects Content */}
          {isLoading ? (
            <div className="mt-6 grid sm:grid-cols-2 xl:grid-cols-3 gap-5" aria-label="Loading projects">
              {[0, 1, 2].map((i) => (
                <div key={i} className="rounded-2xl border border-border bg-card overflow-hidden animate-pulse">
                  <div className="aspect-[16/10] bg-muted" />
                  <div className="p-5 space-y-3">
                    <div className="h-4 w-2/3 rounded bg-muted" />
                    <div className="h-3 w-1/3 rounded bg-muted" />
                  </div>
                </div>
              ))}
            </div>
          ) : isError ? (
            <div className="mt-8 rounded-2xl border border-destructive/30 bg-destructive/5 p-8 text-center" role="alert">
              <p className="font-medium text-destructive">We couldn&rsquo;t load your projects.</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {error instanceof Error ? error.message : "Please try again."}
              </p>
              <Button variant="outline" className="mt-4" onClick={() => refetch()}>
                Try again
              </Button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="mt-8 rounded-2xl border border-dashed border-border bg-card/70 p-10 sm:p-12 text-center">
              <div className="mx-auto max-w-[300px] text-primary/80 mb-3">
                <ArchitecturalBlueprintSvg compact className="w-full h-auto" />
              </div>
              <h2 className="font-display text-xl font-semibold">
                {projects.length === 0 ? "No renovation projects yet" : "No projects match this view"}
              </h2>
              <p className="mt-2 text-sm text-muted-foreground max-w-md mx-auto">
                {projects.length === 0
                  ? "Create your first project and upload a front-facing house photo to map surfaces, assign materials, and generate an INR estimate."
                  : "Clear the search query, pick a different view filter, or start a new renovation project."}
              </p>
              <div className="mt-5 flex justify-center gap-2.5">
                {projects.length > 0 && (searchQuery || filter !== "all") ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setFilter("all");
                      setSearchQuery("");
                    }}
                  >
                    Clear filters
                  </Button>
                ) : null}
                <Button onClick={() => setCreateOpen(true)}>
                  <Plus className="h-4 w-4 mr-1.5" aria-hidden /> New Project
                </Button>
              </div>
            </div>
          ) : viewMode === "grid" ? (
            <div ref={listContainerRef} className="mt-6 grid sm:grid-cols-2 xl:grid-cols-3 gap-5">
              {filtered.map((p) => {
                const targetStepKey = statusToStep(p.status);
                const stepIdx = Math.max(
                  0,
                  WIZARD_STEPS.findIndex((w) => w.key === targetStepKey)
                );
                const currentStepObj = WIZARD_STEPS[stepIdx] ?? WIZARD_STEPS[0];

                return (
                  <article
                    key={p.id}
                    className="home-project-item group rounded-2xl border border-border bg-card overflow-hidden transition-colors duration-200 hover:border-primary/45 focus-within:ring-2 focus-within:ring-ring flex flex-col"
                  >
                    <button
                      className="block w-full text-left"
                      onClick={() => navigate({ name: "project", projectId: p.id, step: targetStepKey })}
                      aria-label={`Open project ${p.name}`}
                    >
                      <div className="relative aspect-[16/10] bg-muted overflow-hidden">
                        {p.thumbnailUrl ? (
                          <img
                            src={p.thumbnailUrl}
                            alt={`Preview of ${p.name}`}
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                            loading="lazy"
                          />
                        ) : (
                          <div className="h-full w-full flex flex-col items-center justify-center gap-2 text-muted-foreground/60 bg-secondary/45">
                            <PencilRuler className="h-7 w-7" aria-hidden />
                            <span className="text-xs">Upload photo to preview</span>
                          </div>
                        )}
                        {p.estimatedCost != null ? (
                          <span className="absolute bottom-2.5 right-2.5 rounded-md bg-stone-950/85 border border-white/15 px-2.5 py-1 text-xs font-mono font-semibold tabular-nums text-white backdrop-blur-sm">
                            ~{formatINRShort(p.estimatedCost)}
                          </span>
                        ) : null}
                        <span className="absolute top-2.5 right-2.5 opacity-0 group-hover:opacity-100 transition-opacity rounded-md bg-primary text-primary-foreground px-2 py-1 text-[11px] font-medium flex items-center gap-1 shadow">
                          Resume <ArrowUpRight className="h-3 w-3" aria-hidden />
                        </span>
                      </div>
                    </button>

                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h2 className="font-medium text-foreground truncate" title={p.name}>
                              {p.name}
                            </h2>
                            <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                              <Clock className="h-3 w-3" aria-hidden /> {timeAgo(p.updatedAt)}
                            </p>
                          </div>
                          <ProjectMenu
                            project={p}
                            onOpen={() => navigate({ name: "project", projectId: p.id, step: targetStepKey })}
                            onRename={() => setRenameTarget(p)}
                            onDuplicate={() => duplicateMutation.mutate(p.id)}
                            duplicating={duplicateMutation.isPending}
                            onDelete={() => setDeleteTarget(p)}
                          />
                        </div>

                        <div className="mt-3.5">
                          <div className="flex items-center justify-between text-[11px] text-muted-foreground mb-1.5">
                            <span className="flex items-center gap-1">
                              <Compass className="h-3 w-3 text-primary" aria-hidden />
                              Step {stepIdx + 1}/{WIZARD_STEPS.length}:{" "}
                              <span className="text-foreground font-medium">{currentStepObj.label}</span>
                            </span>
                            <span className="tabular-nums font-mono">
                              {p.designCount} design{p.designCount === 1 ? "" : "s"}
                            </span>
                          </div>
                          <div className="grid grid-cols-8 gap-1" aria-hidden>
                            {WIZARD_STEPS.map((ws, i) => (
                              <span
                                key={ws.key}
                                className={`h-1.5 rounded-full transition-colors ${
                                  i <= stepIdx ? "bg-primary" : "bg-muted"
                                }`}
                              />
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="pt-2.5 border-t border-border/60 flex items-center justify-between">
                        <Badge variant={badgeVariant(p.status)} className="font-normal">
                          {PROJECT_STATUS_LABELS[p.status] ?? p.status}
                        </Badge>
                        <button
                          type="button"
                          onClick={() => navigate({ name: "project", projectId: p.id, step: targetStepKey })}
                          className="text-xs font-medium text-primary hover:underline"
                        >
                          Open workspace
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            /* Pipeline Table View */
            <div ref={listContainerRef} className="mt-6 rounded-2xl border border-border bg-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-secondary/55 border-b border-border text-xs text-muted-foreground">
                    <tr>
                      <th className="py-3 px-4 font-medium">Project</th>
                      <th className="py-3 px-4 font-medium">Pipeline Stage</th>
                      <th className="py-3 px-4 font-medium">Status</th>
                      <th className="py-3 px-4 font-medium text-right">Estimate</th>
                      <th className="py-3 px-4 font-medium text-right">Updated</th>
                      <th className="py-3 px-4 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {filtered.map((p) => {
                      const targetStepKey = statusToStep(p.status);
                      const stepIdx = Math.max(
                        0,
                        WIZARD_STEPS.findIndex((w) => w.key === targetStepKey)
                      );
                      const currentStepObj = WIZARD_STEPS[stepIdx] ?? WIZARD_STEPS[0];

                      return (
                        <tr
                          key={p.id}
                          className="home-project-item hover:bg-secondary/30 transition-colors"
                        >
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => navigate({ name: "project", projectId: p.id, step: targetStepKey })}
                              className="flex items-center gap-3 text-left font-medium text-foreground hover:text-primary"
                            >
                              <div className="h-10 w-14 rounded-md overflow-hidden bg-muted shrink-0 border border-border">
                                {p.thumbnailUrl ? (
                                  <img
                                    src={p.thumbnailUrl}
                                    alt={p.name}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <div className="h-full w-full flex items-center justify-center text-muted-foreground/60">
                                    <PencilRuler className="h-4 w-4" aria-hidden />
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0">
                                <span className="block truncate max-w-[200px]">{p.name}</span>
                                <span className="text-xs text-muted-foreground font-mono">
                                  {p.designCount} concept{p.designCount === 1 ? "" : "s"}
                                </span>
                              </div>
                            </button>
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <span className="font-mono text-primary mr-1.5">
                              {stepIdx + 1}/{WIZARD_STEPS.length}
                            </span>
                            <span className="text-foreground">{currentStepObj.label}</span>
                          </td>
                          <td className="py-3 px-4">
                            <Badge variant={badgeVariant(p.status)} className="font-normal">
                              {PROJECT_STATUS_LABELS[p.status] ?? p.status}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-foreground font-medium">
                            {p.estimatedCost != null ? `~${formatINRShort(p.estimatedCost)}` : "—"}
                          </td>
                          <td className="py-3 px-4 text-right text-xs text-muted-foreground">
                            {timeAgo(p.updatedAt)}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <ProjectMenu
                              project={p}
                              onOpen={() => navigate({ name: "project", projectId: p.id, step: targetStepKey })}
                              onRename={() => setRenameTarget(p)}
                              onDuplicate={() => duplicateMutation.mutate(p.id)}
                              duplicating={duplicateMutation.isPending}
                              onDelete={() => setDeleteTarget(p)}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>

        <footer className="mt-auto border-t border-border/70">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-4 text-center text-xs text-muted-foreground">
            Estimates are advisory. Verify quantities and rates with local suppliers and contractors.
          </div>
        </footer>
      </div>

      <CreateProjectDialog open={createOpen} onOpenChange={setCreateOpen} />
      <RenameProjectDialog target={renameTarget} onClose={() => setRenameTarget(null)} />

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete project?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove &ldquo;{deleteTarget?.name}&rdquo; — the photo, regions, designs, estimates and reports.
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => {
                if (deleteTarget) {
                  await api.delete(`/api/projects/${deleteTarget.id}`);
                  queryClient.invalidateQueries({ queryKey: ["projects"] });
                }
                setDeleteTarget(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function ProjectMenu({
  project,
  onOpen,
  onRename,
  onDuplicate,
  duplicating,
  onDelete,
}: {
  project: ProjectSummaryDTO;
  onOpen: () => void;
  onRename: () => void;
  onDuplicate: () => void;
  duplicating: boolean;
  onDelete: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label={`Options for ${project.name}`}>
          <MoreVertical className="h-4 w-4" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={onOpen}>
          <FolderOpen className="h-4 w-4 mr-2" aria-hidden /> Open
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onRename}>
          <Pencil className="h-4 w-4 mr-2" aria-hidden /> Rename
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onDuplicate} disabled={duplicating}>
          <Copy className="h-4 w-4 mr-2" aria-hidden /> Duplicate
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={onDelete}>
          <Trash2 className="h-4 w-4 mr-2" aria-hidden /> Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function badgeVariant(status: string): "default" | "secondary" | "outline" | "destructive" {
  if (["ESTIMATED", "COMPLETED", "GENERATED"].includes(status)) return "default";
  if (status === "FAILED") return "destructive";
  if (status === "DRAFT") return "outline";
  return "secondary";
}

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function CreateProjectDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { navigate } = useAppStore();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: () =>
      api.post<{ project: { id: string } }>("/api/projects", {
        name: name.trim(),
        description: description.trim() || null,
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      onOpenChange(false);
      setName("");
      setDescription("");
      setError(null);
      navigate({ name: "project", projectId: res.project.id, step: "upload" });
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Couldn't create the project."),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display">New renovation project</DialogTitle>
          <DialogDescription>
            Name your project — you&rsquo;ll upload your house photo next.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) {
              setError("Give your project a name.");
              return;
            }
            create.mutate();
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor="project-name">Project name</Label>
            <Input
              id="project-name"
              placeholder="e.g. Modern Villa Renovation"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={120}
              aria-invalid={Boolean(error)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="project-desc">
              Description <span className="text-muted-foreground">(optional)</span>
            </Label>
            <Textarea
              id="project-desc"
              placeholder="Goals, style direction, budget thoughts…"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              maxLength={2000}
            />
          </div>
          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden /> : null}
              Create project
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RenameProjectDialog({ target, onClose }: { target: ProjectSummaryDTO | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [initialized, setInitialized] = useState(false);

  if (target && !initialized) {
    setName(target.name);
    setInitialized(true);
  }
  if (!target && initialized) setInitialized(false);

  const rename = useMutation({
    mutationFn: () => api.patch(`/api/projects/${target!.id}`, { name: name.trim() }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      onClose();
    },
  });

  return (
    <Dialog open={Boolean(target)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-display">Rename project</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) rename.mutate();
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor="rename-input">Project name</Label>
            <Input id="rename-input" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={rename.isPending || !name.trim()}>
              {rename.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden /> : null}
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
