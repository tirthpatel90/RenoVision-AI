"use client";

// Step 4 — Design Studio. Region → material assignment with the DB-backed
// catalog, color selection, material info, multiple design concepts (A/B/C),
// autosave, duplicate/delete/preferred, and cost impact preview.

import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/client/api";
import type { AssignmentDTO, DesignDTO, MaterialDTO, ProjectDetailDTO } from "@/lib/client/types";
import { CATEGORY_LABELS, CATEGORY_ORDER, REGION_TYPE_LABELS, REGION_TYPE_COLORS, formatINR } from "@/lib/client/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Plus, Copy, Trash2, MoreVertical, Check, Loader2, ArrowRight, Palette, Star, Save,
  Info, ShieldCheck, Wrench, Layers, ChevronRight, X,
} from "lucide-react";

interface LocalAssignment {
  regionId: string;
  materialId: string;
  colorChoice: string | null;
  colorName: string | null;
  finishChoice: string | null;
  customMaterialRate: number | null;
  customLaborRate: number | null;
  customWastagePercent: number | null;
}

export function DesignStudioStep({
  project,
  onStep,
  refetch,
}: {
  project: ProjectDetailDTO;
  onStep: (step: string) => void;
  refetch: () => void;
}) {
  const queryClient = useQueryClient();
  const [activeDesignId, setActiveDesignId] = useState<string | null>(project.designs[0]?.id ?? null);
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(project.regions[0]?.id ?? null);
  const [assignments, setAssignments] = useState<Record<string, LocalAssignment>>({});
  const [saveState, setSaveState] = useState<"saved" | "saving" | "unsaved">("saved");
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteDesign, setDeleteDesign] = useState<DesignDTO | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);

  const activeDesign = project.designs.find((d) => d.id === activeDesignId) ?? project.designs[0] ?? null;

  // Load assignments for the active design — render-phase derived state reset
  // (React's official pattern for "adjust state when a value changes"), which
  // replaces an effect and avoids cascading renders.
  if (activeDesign && loadedFor !== activeDesign.id) {
    setLoadedFor(activeDesign.id);
    const map: Record<string, LocalAssignment> = {};
    for (const a of activeDesign.assignments) {
      map[a.regionId] = {
        regionId: a.regionId,
        materialId: a.materialId,
        colorChoice: a.colorChoice,
        colorName: a.colorName,
        finishChoice: a.finishChoice,
        customMaterialRate: a.customMaterialRate,
        customLaborRate: a.customLaborRate,
        customWastagePercent: a.customWastagePercent,
      };
    }
    setAssignments(map);
    setSaveState("saved");
  }

  // autosave (debounced 800ms after change)
  const scheduleSave = (next: Record<string, LocalAssignment>) => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    setSaveState("unsaved");
    saveTimer.current = setTimeout(async () => {
      setSaveState("saving");
      try {
        await api.put(`/api/designs/${activeDesign!.id}/assignments`, { assignments: Object.values(next) });
        setSaveState("saved");
        await refetch();
        setLoadedFor(null); // allow reload
      } catch (err) {
        setSaveState("unsaved");
        setError(err instanceof ApiError ? err.message : "Couldn't save — we'll retry on your next change.");
      }
    }, 800);
  };

  const setAssignment = (regionId: string, patch: Partial<LocalAssignment>) => {
    const current = assignments[regionId] ?? {
      regionId,
      materialId: "",
      colorChoice: null,
      colorName: null,
      finishChoice: null,
      customMaterialRate: null,
      customLaborRate: null,
      customWastagePercent: null,
    };
    const next = { ...assignments, [regionId]: { ...current, ...patch } };
    setAssignments(next);
    scheduleSave(next);
  };

  const clearAssignment = (regionId: string) => {
    const next = { ...assignments };
    delete next[regionId];
    setAssignments(next);
    scheduleSave(next);
  };

  const saveNow = async () => {
    if (!activeDesign) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    setSaveState("saving");
    try {
      await api.put(`/api/designs/${activeDesign.id}/assignments`, { assignments: Object.values(assignments) });
      setSaveState("saved");
      await refetch();
      setLoadedFor(null);
    } catch (err) {
      setSaveState("unsaved");
      setError(err instanceof ApiError ? err.message : "Couldn't save. Please try again.");
    }
  };

  // materials catalog
  const { data: materialsData } = useQuery({
    queryKey: ["materials"],
    queryFn: () => api.get<{ materials: MaterialDTO[] }>("/api/materials"),
    staleTime: 5 * 60 * 1000,
  });
  const materials = materialsData?.materials ?? [];

  const selectedRegion = project.regions.find((r) => r.id === selectedRegionId) ?? null;
  const currentAssignment = selectedRegionId ? assignments[selectedRegionId] : undefined;
  const currentMaterial = currentAssignment ? materials.find((m) => m.id === currentAssignment.materialId) : undefined;

  const assignedCount = Object.keys(assignments).length;

  const image = project.images.find((i) => i.kind === "ORIGINAL");

  if (project.regions.length === 0) {
    return (
      <CenterNotice
        title="No regions yet"
        text="Detect and review your home's regions first."
        action={<Button onClick={() => onStep("regions")}>Go to region map</Button>}
      />
    );
  }

  return (
    <div>
      {/* ===== top bar: designs + save state ===== */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 flex-wrap" role="tablist" aria-label="Design concepts">
            {project.designs.map((d) => (
              <button
                key={d.id}
                role="tab"
                aria-selected={d.id === activeDesign?.id}
                onClick={() => setActiveDesignId(d.id)}
                className={`group inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                  d.id === activeDesign?.id
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-secondary-foreground hover:bg-secondary/70"
                }`}
              >
                {d.isPreferred ? <Star className="h-3.5 w-3.5 fill-current" aria-hidden /> : null}
                {d.name.length > 24 ? `${d.name.slice(0, 24)}…` : d.name}
              </button>
            ))}
          </div>
          <Button variant="outline" size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4 mr-1" aria-hidden /> New design
          </Button>
          {activeDesign ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="h-9 w-9" aria-label="Design options">
                  <MoreVertical className="h-4 w-4" aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                <DropdownMenuItem
                  onClick={async () => {
                    await api.post(`/api/designs/${activeDesign.id}/duplicate`);
                    await refetch();
                  }}
                >
                  <Copy className="h-4 w-4 mr-2" aria-hidden /> Duplicate design
                </DropdownMenuItem>
                {!activeDesign.isPreferred ? (
                  <DropdownMenuItem
                    onClick={async () => {
                      await api.post(`/api/designs/${activeDesign.id}/preferred`);
                      await refetch();
                    }}
                  >
                    <Star className="h-4 w-4 mr-2" aria-hidden /> Mark as preferred
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => setDeleteDesign(activeDesign)}>
                  <Trash2 className="h-4 w-4 mr-2" aria-hidden /> Delete design
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>
        <div className="flex items-center gap-2 text-sm" aria-live="polite">
          {saveState === "saving" ? (
            <span className="inline-flex items-center gap-1.5 text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Saving…</span>
          ) : saveState === "unsaved" ? (
            <span className="inline-flex items-center gap-1.5 text-amber-700"><span className="h-2 w-2 rounded-full bg-amber-500" aria-hidden /> Unsaved changes</span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-muted-foreground"><Check className="h-3.5 w-3.5 text-primary" aria-hidden /> Saved</span>
          )}
          {saveState === "unsaved" ? (
            <Button size="sm" variant="outline" onClick={saveNow}>
              <Save className="h-3.5 w-3.5 mr-1" aria-hidden /> Save now
            </Button>
          ) : null}
        </div>
      </div>

      {error ? (
        <div className="mt-4 rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive flex items-center justify-between" role="alert">
          <span>{error}</span>
          <button onClick={() => setError(null)} aria-label="Dismiss"><X className="h-4 w-4" aria-hidden /></button>
        </div>
      ) : null}

      {activeDesign ? (
        <div className="mt-5 grid lg:grid-cols-[260px_minmax(0,1fr)_340px] gap-5 items-start">
          {/* ===== left: regions ===== */}
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="px-4 py-3 border-b border-border flex items-center justify-between">
              <h3 className="text-sm font-semibold">Regions</h3>
              <Badge variant="secondary" className="font-normal">{assignedCount}/{project.regions.length}</Badge>
            </div>
            <ul className="max-h-[520px] overflow-y-auto scrollbar-thin divide-y divide-border/70">
              {project.regions.map((r) => {
                const a = assignments[r.id];
                const mat = a ? materials.find((m) => m.id === a.materialId) : undefined;
                return (
                  <li key={r.id}>
                    <button
                      className={`w-full text-left px-4 py-3 transition-colors ${r.id === selectedRegionId ? "bg-primary/5" : "hover:bg-secondary/50"}`}
                      onClick={() => setSelectedRegionId(r.id)}
                      aria-current={r.id === selectedRegionId ? "true" : undefined}
                    >
                      <div className="flex items-center gap-2">
                        <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: REGION_TYPE_COLORS[r.type] ?? "#57534E" }} aria-hidden />
                        <span className="text-sm font-medium truncate flex-1">{r.label}</span>
                        {mat ? <Check className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden /> : null}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground truncate pl-5">
                        {mat ? mat.name : `${REGION_TYPE_LABELS[r.type]} — no material`}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* ===== center: house preview with assignments ===== */}
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            {image ? (
              <div className="relative">
                <img src={image.url} alt="Your house with material assignments" className="w-full" draggable={false} />
                <svg viewBox="0 0 1000 700" className="absolute inset-0 h-full w-full" preserveAspectRatio="none" aria-hidden>
                  {project.regions.map((r) => {
                    const a = assignments[r.id];
                    const fill = a?.colorChoice ?? (a ? (materials.find((m) => m.id === a.materialId)?.swatchColors[0] ?? REGION_TYPE_COLORS[r.type]) : REGION_TYPE_COLORS[r.type]);
                    const active = r.id === selectedRegionId;
                    const w = 1000, h = 700;
                    const pts = r.polygon.map((p) => `${p.x * w},${p.y * h}`).join(" ");
                    return (
                      <polygon
                        key={r.id}
                        points={pts}
                        fill={a ? fill : REGION_TYPE_COLORS[r.type]}
                        fillOpacity={a ? 0.45 : 0.12}
                        stroke={active ? "#1C1917" : fill}
                        strokeWidth={active ? 3 : 1.5}
                        className="cursor-pointer transition-all"
                        onClick={() => setSelectedRegionId(r.id)}
                      />
                    );
                  })}
                </svg>
              </div>
            ) : null}
            <div className="p-4 border-t border-border">
              {/* material swatch legend */}
              <div className="flex flex-wrap gap-2">
                {Object.entries(assignments).map(([regionId, a]) => {
                  const r = project.regions.find((x) => x.id === regionId);
                  const mat = materials.find((m) => m.id === a.materialId);
                  if (!r || !mat) return null;
                  return (
                    <span key={regionId} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/60 pl-1.5 pr-3 py-1 text-xs">
                      <span className="h-3.5 w-3.5 rounded-full border border-border" style={{ background: a.colorChoice ?? mat.swatchColors[0] }} aria-hidden />
                      {r.label}: {mat.name.length > 22 ? `${mat.name.slice(0, 22)}…` : mat.name}
                    </span>
                  );
                })}
                {assignedCount === 0 ? (
                  <p className="text-sm text-muted-foreground">Pick a region on the left, then choose a material →</p>
                ) : null}
              </div>
            </div>
          </div>

          {/* ===== right: material picker / info ===== */}
          <div>
            {selectedRegion ? (
              <MaterialPanel
                key={selectedRegion.id}
                region={selectedRegion}
                materials={materials}
                assignment={currentAssignment}
                material={currentMaterial}
                onSelect={(materialId) => setAssignment(selectedRegion.id, { materialId, customMaterialRate: null, customLaborRate: null, customWastagePercent: null })}
                onColor={(hex, name) => setAssignment(selectedRegion.id, { colorChoice: hex, colorName: name })}
                onClear={() => clearAssignment(selectedRegion.id)}
              />
            ) : (
              <div className="rounded-xl border border-dashed border-border p-6 text-sm text-muted-foreground">
                Select a region to assign materials.
              </div>
            )}
          </div>
        </div>
      ) : (
        <CenterNotice
          title="No design concepts yet"
          text="Create your first design concept to start assigning materials."
          action={<Button onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4 mr-1.5" aria-hidden /> New design</Button>}
        />
      )}

      {/* bottom action bar */}
      {activeDesign ? (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-5 py-4">
          <div className="text-sm text-muted-foreground">
            {assignedCount === 0
              ? "Assign materials to at least one region to continue."
              : `${assignedCount} region${assignedCount > 1 ? "s" : ""} assigned${assignedCount < project.regions.length ? ` · ${project.regions.length - assignedCount} remaining` : ""}`}
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button
              variant="outline"
              onClick={() => onStep("estimate")}
              disabled={assignedCount === 0}
            >
              Skip to estimate
            </Button>
            <Button onClick={() => onStep("visualize")} disabled={assignedCount === 0 || saveState !== "saved"}>
              Continue to visualization <ArrowRight className="h-4 w-4 ml-1.5" aria-hidden />
            </Button>
          </div>
        </div>
      ) : null}

      {/* create design dialog */}
      <CreateDesignDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        projectId={project.project.id}
        hasDesigns={project.designs.length > 0}
        firstDesignId={project.designs[0]?.id}
        onCreated={async (id) => {
          await refetch();
          setLoadedFor(null);
          setActiveDesignId(id);
        }}
      />

      {/* delete design confirm */}
      <Dialog open={Boolean(deleteDesign)} onOpenChange={(open) => !open && setDeleteDesign(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete design concept?</DialogTitle>
            <DialogDescription>
              &ldquo;{deleteDesign?.name}&rdquo; and its assignments, generated images and estimates will be removed.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleteDesign(null)}>Cancel</Button>
            <Button
              variant="destructive"
              onClick={async () => {
                if (deleteDesign) {
                  try {
                    await api.delete(`/api/designs/${deleteDesign.id}`);
                    await refetch();
                    setActiveDesignId(null);
                  } catch (err) {
                    setError(err instanceof ApiError ? err.message : "Couldn't delete the design.");
                  }
                }
                setDeleteDesign(null);
              }}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ============ material picker + info panel ============

function MaterialPanel({
  region,
  materials,
  assignment,
  material,
  onSelect,
  onColor,
  onClear,
}: {
  region: { id: string; type: string; label: string };
  materials: MaterialDTO[];
  assignment?: LocalAssignment;
  material?: MaterialDTO;
  onSelect: (materialId: string) => void;
  onColor: (hex: string, name: string) => void;
  onClear: () => void;
}) {
  const [category, setCategory] = useState<string>(material?.category ?? "PAINT");
  const [compareMode, setCompareMode] = useState(false);

  const suitable = useMemo(
    () => materials.filter((m) => m.suitableSurfaces.includes(region.type)),
    [materials, region.type]
  );
  const others = useMemo(
    () => materials.filter((m) => !m.suitableSurfaces.includes(region.type)),
    [materials, region.type]
  );
  const inCategory = (list: MaterialDTO[]) => list.filter((m) => m.category === category);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-card p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              <Palette className="h-4 w-4 text-primary" aria-hidden /> {region.label}
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">{REGION_TYPE_LABELS[region.type]}</p>
          </div>
          {assignment ? (
            <Button variant="ghost" size="sm" className="h-7 text-xs text-destructive hover:text-destructive" onClick={onClear}>
              Remove
            </Button>
          ) : null}
        </div>
      </div>

      {/* current selection details */}
      {material && assignment ? (
        <div className="rounded-xl border border-primary/30 bg-primary/[0.04] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-semibold">{material.name}</h4>
            <Badge className="font-normal">{CATEGORY_LABELS[material.category]}</Badge>
          </div>

          {/* color options */}
          {material.colorOptions.length > 0 ? (
            <div>
              <p className="text-xs font-medium text-muted-foreground mb-2">Color / shade</p>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Color options">
                {material.colorOptions.map((c) => {
                  const selected = assignment.colorChoice === c.hex;
                  return (
                    <button
                      key={c.hex}
                      role="radio"
                      aria-checked={selected}
                      title={c.name}
                      onClick={() => onColor(c.hex, c.name)}
                      className={`h-8 w-8 rounded-full border-2 transition-all ${selected ? "border-primary ring-2 ring-ring scale-110" : "border-border hover:scale-105"}`}
                      style={{ background: c.hex }}
                    >
                      <span className="sr-only">{c.name}</span>
                    </button>
                  );
                })}
              </div>
              {assignment.colorName ? <p className="mt-1.5 text-xs text-muted-foreground">{assignment.colorName}</p> : null}
            </div>
          ) : null}

          {/* quick facts */}
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
            <Fact label="Finish" value={material.finish} />
            <Fact label={material.coverage ? "Coverage" : "Pricing"} value={material.coverage ? `${material.coverage} sq.ft / ${material.unit}` : `per ${material.unit}`} />
            <Fact label="Material rate" value={formatINR(material.materialRate)} />
            <Fact
              label="Labor rate"
              value={
                material.laborBasis === "per_sqft"
                  ? `${formatINR(material.laborRate)}/sq.ft`
                  : material.laborBasis === "per_rft"
                    ? `${formatINR(material.laborRate)}/r.ft`
                    : `${formatINR(material.laborRate)}/${material.unit}`
              }
            />
            <Fact label="Wastage allowance" value={`${material.wastagePercent}%`} />
            <Fact label="Unit" value={material.unit} />
          </dl>

          {/* ratings */}
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs">
            <Rating icon={ShieldCheck} label="Durability" value={material.durabilityRating} />
            <Rating icon={Wrench} label="Low maintenance" value={6 - material.maintenanceRating} />
          </div>

          {/* deep info */}
          <details className="group text-xs">
            <summary className="cursor-pointer font-medium text-primary flex items-center gap-1">
              <Info className="h-3.5 w-3.5" aria-hidden /> Full material profile
            </summary>
            <div className="mt-2.5 space-y-3 text-muted-foreground">
              <p>{material.description}</p>
              <div>
                <p className="font-medium text-foreground">Recommended usage</p>
                <p className="mt-0.5">{material.recommendedUsage}</p>
              </div>
              <div>
                <p className="font-medium text-foreground">Advantages</p>
                <ul className="mt-0.5 space-y-0.5">
                  {material.advantages.map((a) => <li key={a} className="flex gap-1.5"><Check className="h-3 w-3 mt-0.5 text-primary shrink-0" aria-hidden />{a}</li>)}
                </ul>
              </div>
              <div>
                <p className="font-medium text-foreground">Limitations</p>
                <ul className="mt-0.5 space-y-0.5">
                  {material.limitations.map((l) => <li key={l} className="flex gap-1.5"><span className="text-amber-600 mt-0.5" aria-hidden>!</span>{l}</li>)}
                </ul>
              </div>
              {material.coverageNote ? <p className="italic">{material.coverageNote}</p> : null}
            </div>
          </details>
        </div>
      ) : null}

      {/* category tabs */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="px-4 pt-3 pb-2 flex items-center justify-between">
          <h4 className="text-sm font-semibold">Choose a material</h4>
          <button
            className="text-xs text-primary hover:underline"
            onClick={() => setCompareMode((m) => !m)}
            aria-pressed={compareMode}
          >
            {compareMode ? "Hide comparison" : "Compare all"}
          </button>
        </div>
        <div className="flex gap-1.5 overflow-x-auto scrollbar-thin px-4 pb-2.5" role="tablist" aria-label="Material categories">
          {CATEGORY_ORDER.map((c) => {
            const count = suitable.filter((m) => m.category === c).length;
            if (count === 0 && !compareMode) return null;
            return (
              <button
                key={c}
                role="tab"
                aria-selected={category === c}
                onClick={() => setCategory(c)}
                className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                  category === c ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground hover:bg-secondary/70"
                }`}
              >
                {CATEGORY_LABELS[c]}
              </button>
            );
          })}
        </div>

        {/* material list */}
        <ul className="divide-y divide-border/70 max-h-[420px] overflow-y-auto scrollbar-thin border-t border-border">
          {(compareMode ? [...inCategory(suitable), ...inCategory(others)] : inCategory(suitable)).map((m) => {
            const isCurrent = assignment?.materialId === m.id;
            const isSuitable = m.suitableSurfaces.includes(region.type);
            return (
              <li key={m.id}>
                <button
                  className={`w-full text-left px-4 py-3 transition-colors ${isCurrent ? "bg-primary/5" : "hover:bg-secondary/50"}`}
                  onClick={() => onSelect(m.id)}
                  aria-pressed={isCurrent}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 rounded-lg overflow-hidden border border-border" aria-hidden>
                      {m.swatchColors.slice(0, 3).map((c) => (
                        <span key={c} className="flex-1" style={{ background: c }} />
                      ))}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium truncate">{m.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatINR(m.materialRate)}/{m.unit}
                        {m.coverage ? ` · ${m.coverage} sq.ft coverage` : ""}
                        {!isSuitable ? " · rarely used here" : ""}
                      </p>
                    </div>
                    {isCurrent ? <Check className="h-4 w-4 text-primary shrink-0" aria-hidden /> : <ChevronRight className="h-4 w-4 text-muted-foreground/40 shrink-0" aria-hidden />}
                  </div>
                </button>
              </li>
            );
          })}
          {(compareMode ? [...inCategory(suitable), ...inCategory(others)] : inCategory(suitable)).length === 0 ? (
            <li className="px-4 py-6 text-sm text-muted-foreground text-center">
              No {CATEGORY_LABELS[category].toLowerCase()} here. Try another category.
            </li>
          ) : null}
        </ul>
      </div>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium mt-0.5">{value}</dd>
    </div>
  );
}

function Rating({ icon: Icon, label, value }: { icon: typeof ShieldCheck; label: string; value: number }) {
  return (
    <div className="flex items-center gap-1.5">
      <Icon className="h-3.5 w-3.5 text-primary" aria-hidden />
      <span className="text-muted-foreground">{label}</span>
      <span className="flex gap-0.5" aria-label={`${label}: ${value} out of 5`}>
        {[1, 2, 3, 4, 5].map((i) => (
          <span key={i} className={`h-2 w-2 rounded-full ${i <= value ? "bg-primary" : "bg-border"}`} aria-hidden />
        ))}
      </span>
    </div>
  );
}

function CreateDesignDialog({
  open, onOpenChange, projectId, hasDesigns, firstDesignId, onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  hasDesigns: boolean;
  firstDesignId?: string;
  onCreated: (id: string) => void;
}) {
  const [name, setName] = useState("");
  const [style, setStyle] = useState("");
  const [copy, setCopy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Give the design a name.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.post<{ design: { id: string } }>(`/api/projects/${projectId}/designs`, {
        name: name.trim(),
        styleTag: style || null,
        ...(copy && hasDesigns && firstDesignId ? { copyFromDesignId: firstDesignId } : {}),
      });
      onCreated(res.design.id);
      onOpenChange(false);
      setName("");
      setStyle("");
      setCopy(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't create the design.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display">New design concept</DialogTitle>
          <DialogDescription>
            Each design keeps its own materials, colors, images and estimate — compare them side by side later.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="design-name" className="text-sm font-medium">Name</label>
            <Input id="design-name" placeholder="e.g. Design B — Earthy Classic" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="design-style" className="text-sm font-medium">Style direction <span className="text-muted-foreground font-normal">(optional)</span></label>
            <Input id="design-style" placeholder="Modern, Luxury, Minimal, Contemporary…" value={style} onChange={(e) => setStyle(e.target.value)} maxLength={40} />
          </div>
          {hasDesigns ? (
            <label className="flex items-center gap-2.5 text-sm">
              <input type="checkbox" checked={copy} onChange={(e) => setCopy(e.target.checked)} className="h-4 w-4 rounded accent-[var(--primary)]" />
              Start from the current design&rsquo;s materials
            </label>
          ) : null}
          {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden /> : null}
              Create design
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CenterNotice({ title, text, action }: { title: string; text: string; action?: React.ReactNode }) {
  return (
    <div className="max-w-md mx-auto mt-16 rounded-xl border border-dashed border-border bg-card/50 p-10 text-center">
      <Layers className="mx-auto h-8 w-8 text-muted-foreground/50" aria-hidden />
      <h2 className="mt-4 font-display text-xl font-semibold">{title}</h2>
      <p className="mt-2 text-sm text-muted-foreground">{text}</p>
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </div>
  );
}
