"use client";

// Dashboard — welcome, project grid with open/edit/rename/duplicate/delete,
// create-new-project dialog, last-edited, preview thumbnails, cost, status.

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAppStore } from "@/lib/client/store";
import { api } from "@/lib/client/api";
import type { ProjectSummaryDTO } from "@/lib/client/types";
import { formatINR, formatINRShort, timeAgo, PROJECT_STATUS_LABELS, statusToStep } from "@/lib/client/format";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Home, Plus, MoreVertical, FolderOpen, Pencil, Copy, Trash2, Loader2, Clock, IndianRupee,
  PencilRuler, LogOut, LayoutGrid, ListFilter, SearchX,
} from "lucide-react";

type Filter = "all" | "drafts" | "completed";

export function Dashboard({ onLogout }: { onLogout: () => void }) {
  const { user, navigate } = useAppStore();
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProjectSummaryDTO | null>(null);
  const [renameTarget, setRenameTarget] = useState<ProjectSummaryDTO | null>(null);
  const [filter, setFilter] = useState<Filter>("all");

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["projects"],
    queryFn: () => api.get<{ projects: ProjectSummaryDTO[] }>("/api/projects"),
  });

  const projects = data?.projects ?? [];
  const filtered = projects.filter((p) => {
    if (filter === "drafts") return ["DRAFT", "UPLOADED", "ANALYZING", "ANALYZED", "DESIGNING", "GENERATING", "FAILED"].includes(p.status);
    if (filter === "completed") return ["ESTIMATED", "COMPLETED"].includes(p.status);
    return true;
  });

  const duplicateMutation = useMutation({
    mutationFn: (id: string) => api.post<{ project: { id: string } }>(`/api/projects/${id}/duplicate`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["projects"] }),
  });

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* header */}
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur-md">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 h-16 flex items-center justify-between">
          <a href="#/dashboard" className="flex items-center gap-2.5" aria-label="Dashboard">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Home className="h-4.5 w-4.5" aria-hidden />
            </span>
            <span className="font-display text-lg font-semibold">RenoVision<span className="text-primary"> AI</span></span>
          </a>
          <div className="flex items-center gap-3">
            <span className="hidden sm:block text-sm text-muted-foreground">{user?.email}</span>
            <ThemeToggle />
            <Button variant="ghost" size="sm" onClick={onLogout} aria-label="Sign out">
              <LogOut className="h-4 w-4 mr-1.5" aria-hidden /> Sign out
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 py-8">
        {/* welcome */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-semibold tracking-tight">
              {greeting()}, {user?.name?.split(" ")[0] ?? "there"}
            </h1>
            <p className="mt-1 text-muted-foreground">Pick up where you left off, or start a new renovation plan.</p>
          </div>
          <Button onClick={() => setCreateOpen(true)} className="h-11 px-5">
            <Plus className="h-4 w-4 mr-1.5" aria-hidden /> New Project
          </Button>
        </div>

        {user?.isDemo ? (
          <div className="mt-5 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm text-primary-foreground/90 text-foreground">
            You&rsquo;re exploring the <strong>shared demo account</strong> — changes you make here are visible to other demo users.
          </div>
        ) : null}

        {/* filters */}
        <div className="mt-8 flex items-center gap-2" role="tablist" aria-label="Filter projects">
          {([["all", "All projects"], ["drafts", "In progress"], ["completed", "Estimated / Completed"]] as Array<[Filter, string]>).map(([key, label]) => (
            <button
              key={key}
              role="tab"
              aria-selected={filter === key}
              onClick={() => setFilter(key)}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                filter === key ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground hover:bg-secondary/70"
              }`}
            >
              {key === "all" ? <LayoutGrid className="h-3.5 w-3.5" aria-hidden /> : <ListFilter className="h-3.5 w-3.5" aria-hidden />}
              {label}
            </button>
          ))}
        </div>

        {/* projects */}
        {isLoading ? (
          <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-5" aria-label="Loading projects">
            {[0, 1, 2].map((i) => (
              <div key={i} className="rounded-xl border border-border bg-card overflow-hidden animate-pulse">
                <div className="aspect-[16/10] bg-muted" />
                <div className="p-5 space-y-3">
                  <div className="h-4 w-2/3 rounded bg-muted" />
                  <div className="h-3 w-1/3 rounded bg-muted" />
                </div>
              </div>
            ))}
          </div>
        ) : isError ? (
          <div className="mt-10 rounded-xl border border-destructive/30 bg-destructive/5 p-8 text-center" role="alert">
            <p className="font-medium text-destructive">We couldn&rsquo;t load your projects.</p>
            <p className="mt-1 text-sm text-muted-foreground">{error instanceof Error ? error.message : "Please try again."}</p>
            <Button variant="outline" className="mt-4" onClick={() => refetch()}>Try again</Button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="mt-10 rounded-xl border border-dashed border-border bg-card/50 p-12 text-center">
            <SearchX className="mx-auto h-10 w-10 text-muted-foreground/50" aria-hidden />
            <h2 className="mt-4 font-display text-xl font-semibold">
              {projects.length === 0 ? "No projects yet" : "Nothing in this view"}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground max-w-sm mx-auto">
              {projects.length === 0
                ? "Create your first project and upload a photo of your house to see it renovated."
                : "Try a different filter, or start a new project."}
            </p>
            <Button className="mt-5" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4 mr-1.5" aria-hidden /> New Project
            </Button>
          </div>
        ) : (
          <div className="mt-6 grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map((p) => (
              <article
                key={p.id}
                className="group rounded-xl border border-border bg-card overflow-hidden transition-all hover:shadow-lg hover:border-primary/40 focus-within:ring-2 focus-within:ring-ring"
              >
                <button
                  className="block w-full text-left"
                  onClick={() => navigate({ name: "project", projectId: p.id, step: statusToStep(p.status) })}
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
                      <div className="h-full w-full flex items-center justify-center text-muted-foreground/50">
                        <PencilRuler className="h-8 w-8" aria-hidden />
                      </div>
                    )}
                    {p.estimatedCost != null ? (
                      <span className="absolute bottom-2 right-2 rounded-md bg-black/70 px-2 py-1 text-xs font-semibold text-white backdrop-blur-sm">
                        ~{formatINRShort(p.estimatedCost)}
                      </span>
                    ) : null}
                  </div>
                </button>
                <div className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="font-medium truncate" title={p.name}>{p.name}</h2>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                        <Clock className="h-3 w-3" aria-hidden /> {timeAgo(p.updatedAt)}
                      </p>
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label={`Options for ${p.name}`}>
                          <MoreVertical className="h-4 w-4" aria-hidden />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => navigate({ name: "project", projectId: p.id, step: statusToStep(p.status) })}>
                          <FolderOpen className="h-4 w-4 mr-2" aria-hidden /> Open
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => setRenameTarget(p)}>
                          <Pencil className="h-4 w-4 mr-2" aria-hidden /> Rename
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => duplicateMutation.mutate(p.id)} disabled={duplicateMutation.isPending}>
                          <Copy className="h-4 w-4 mr-2" aria-hidden /> Duplicate
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => setDeleteTarget(p)}>
                          <Trash2 className="h-4 w-4 mr-2" aria-hidden /> Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <Badge variant={badgeVariant(p.status)} className="font-normal">
                      {PROJECT_STATUS_LABELS[p.status] ?? p.status}
                    </Badge>
                    <span className="text-xs text-muted-foreground">{p.designCount} design{p.designCount === 1 ? "" : "s"}</span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      <footer className="mt-auto border-t border-border">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-4 text-center text-xs text-muted-foreground">
          Estimates are advisory. Verify with local suppliers and contractors.
        </div>
      </footer>

      {/* create dialog */}
      <CreateProjectDialog open={createOpen} onOpenChange={setCreateOpen} />

      {/* rename dialog */}
      <RenameProjectDialog target={renameTarget} onClose={() => setRenameTarget(null)} />

      {/* delete confirmation */}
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
    mutationFn: () => api.post<{ project: { id: string } }>("/api/projects", { name: name.trim(), description: description.trim() || null }),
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
            <Label htmlFor="project-desc">Description <span className="text-muted-foreground">(optional)</span></Label>
            <Textarea
              id="project-desc"
              placeholder="Goals, style direction, budget thoughts…"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              maxLength={2000}
            />
          </div>
          {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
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
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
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
