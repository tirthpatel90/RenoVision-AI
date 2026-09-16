"use client";

// Step 4 — Design Studio. Region → material assignment with the DB-backed
// catalog, color selection, material info, multiple design concepts (A/B/C),
// autosave, duplicate/delete/preferred, and cost impact preview.

import React, { useMemo, useRef, useState } from "react";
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
  Info, ShieldCheck, Wrench, Layers, ChevronRight, X, Paintbrush, Mountain,
  Grid2X2, Sparkles, Shield, Box, CheckCircle2,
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

const CATEGORY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  PAINT: Paintbrush,
  STONE_CLADDING: Mountain,
  TILES: Grid2X2,
  TEXTURE: Sparkles,
  GLASS_RAILING: Shield,
  METAL_RAILING: Layers,
  PANELS: Box,
};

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
  const [hoveredRegionId, setHoveredRegionId] = useState<string | null>(null);
  const [assignments, setAssignments] = useState<Record<string, LocalAssignment>>({});
  const [saveState, setSaveState] = useState<"saved" | "saving" | "unsaved">("saved");
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteDesign, setDeleteDesign] = useState<DesignDTO | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [imageRatio, setImageRatio] = useState<number | null>(null);

  const activeDesign = project.designs.find((d) => d.id === activeDesignId) ?? project.designs[0] ?? null;

  // Load assignments for the active design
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

  // autosave (debounced 400ms after change)
  // NOTE: we do NOT refetch or reset loadedFor on autosave — that would race against
  // in-progress user picks and cause materials to de-select themselves.
  // We only reload assignments when switching designs (loadedFor check above).
  const scheduleSave = (next: Record<string, LocalAssignment>) => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    setSaveState("unsaved");
    saveTimer.current = setTimeout(async () => {
      setSaveState("saving");
      try {
        await api.put(`/api/designs/${activeDesign!.id}/assignments`, { assignments: Object.values(next) });
        setSaveState("saved");
        // Silently sync project state but do NOT reset loadedFor — that would blow away
        // any in-flight user selections by re-reading stale DB data mid-interaction.
        refetch();
      } catch (err) {
        setSaveState("unsaved");
        setError(err instanceof ApiError ? err.message : "Couldn't save — we'll retry on your next change.");
      }
    }, 400);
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
      refetch();
    } catch (err) {
      setSaveState("unsaved");
      setError(err instanceof ApiError ? err.message : "Couldn't save. Please try again.");
    }
  };

  // materials catalog — fetched once per session and cached for 5 min.
  // placeholderData: keepPreviousData ensures previous cached materials render
  // immediately if the cache is warm (no blank flash on navigation back to design).
  const { data: materialsData, isLoading: materialsLoading } = useQuery({
    queryKey: ["materials"],
    queryFn: () => api.get<{ materials: MaterialDTO[] }>("/api/materials"),
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    placeholderData: (prev) => prev,
  });
  const materials = materialsData?.materials ?? [];

  const selectedRegion = project.regions.find((r) => r.id === selectedRegionId) ?? project.regions[0] ?? null;
  const currentAssignment = selectedRegion ? assignments[selectedRegion.id] : undefined;
  const currentMaterial = currentAssignment ? materials.find((m) => m.id === currentAssignment.materialId) : undefined;

  const assignedCount = Object.keys(assignments).length;
  const totalRegions = project.regions.length;
  const progressPercent = totalRegions > 0 ? Math.round((assignedCount / totalRegions) * 100) : 0;

  const image = project.images.find((i) => i.kind === "ORIGINAL");
  const svgW = 1000;
  const svgH = imageRatio
    ? Math.round(1000 / imageRatio)
    : image?.width && image.height
      ? Math.round((1000 * image.height) / image.width)
      : 700;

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
                className={`group inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium transition-all ${
                  d.id === activeDesign?.id
                    ? "bg-primary text-primary-foreground shadow-sm scale-105"
                    : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
                }`}
              >
                {d.isPreferred ? <Star className="h-3.5 w-3.5 fill-current" aria-hidden /> : null}
                {d.name.length > 24 ? `${d.name.slice(0, 24)}…` : d.name}
              </button>
            ))}
          </div>
          <Button variant="outline" size="sm" onClick={() => setCreateOpen(true)} className="rounded-full">
            <Plus className="h-4 w-4 mr-1" aria-hidden /> New design
          </Button>
          {activeDesign ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="h-9 w-9 rounded-full" aria-label="Design options">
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
            <span className="inline-flex items-center gap-1.5 text-amber-700"><span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" aria-hidden /> Unsaved changes</span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-emerald-600 font-medium"><Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden /> Auto-saved</span>
          )}
          {saveState === "unsaved" ? (
            <Button size="sm" variant="outline" onClick={saveNow} className="h-8">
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
        <div className="mt-5 grid lg:grid-cols-[280px_minmax(0,1fr)_380px] gap-5 items-start">
          {/* ===== left: regions list ===== */}
          <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-border bg-muted/30">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold flex items-center gap-1.5">
                  <Palette className="h-4 w-4 text-primary" /> House Facade Areas
                </h3>
                <Badge variant={assignedCount === totalRegions ? "default" : "secondary"} className="text-xs">
                  {assignedCount}/{totalRegions}
                </Badge>
              </div>
              <div className="mt-2.5 space-y-1">
                <div className="flex justify-between text-[11px] text-muted-foreground">
                  <span>Design completion</span>
                  <span className="font-medium">{progressPercent}%</span>
                </div>
                <Progress value={progressPercent} className="h-1.5 bg-muted" />
              </div>
            </div>

            <ul className="max-h-[540px] overflow-y-auto scrollbar-thin divide-y divide-border/60">
              {project.regions.map((r) => {
                const a = assignments[r.id];
                const mat = a ? materials.find((m) => m.id === a.materialId) : undefined;
                const isSelected = r.id === selectedRegionId;
                const isHovered = r.id === hoveredRegionId;
                const swatch = a?.colorChoice ?? mat?.swatchColors?.[0] ?? REGION_TYPE_COLORS[r.type] ?? "#57534E";

                return (
                  <li key={r.id}>
                    <button
                      className={`w-full text-left px-4 py-3 transition-all relative ${
                        isSelected
                          ? "bg-primary/10 border-l-4 border-l-primary shadow-inner"
                          : isHovered
                            ? "bg-secondary/60 border-l-4 border-l-primary/40"
                            : "border-l-4 border-l-transparent hover:bg-secondary/40"
                      }`}
                      onClick={() => setSelectedRegionId(r.id)}
                      onMouseEnter={() => setHoveredRegionId(r.id)}
                      onMouseLeave={() => setHoveredRegionId(null)}
                      aria-current={isSelected ? "true" : undefined}
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-4 w-4 shrink-0 rounded-full border border-border shadow-xs"
                          style={{ background: swatch }}
                          aria-hidden
                        />
                        <span className="text-sm font-medium truncate flex-1">{r.label}</span>
                        {mat ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-label="Assigned" />
                        ) : (
                          <span className="h-2 w-2 rounded-full bg-amber-400 shrink-0" title="Needs material" />
                        )}
                      </div>
                      <div className="mt-1 flex items-center justify-between pl-6 text-xs text-muted-foreground">
                        <span className="truncate max-w-[170px] font-normal">
                          {mat ? mat.name : `${REGION_TYPE_LABELS[r.type] ?? r.type}`}
                        </span>
                        {!mat ? (
                          <span className="text-amber-600 font-medium text-[11px]">Pick material →</span>
                        ) : (
                          <span className="text-emerald-600 text-[11px] font-medium">Ready</span>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* ===== center: house preview with interactive overlay ===== */}
          <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-border bg-muted/20 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold">Facade Visualization &amp; Selection</h3>
                <p className="text-xs text-muted-foreground">Click any surface on your house to assign or change its material</p>
              </div>
              {selectedRegion ? (
                <Badge variant="outline" className="bg-primary/5 text-primary border-primary/30">
                  Selected: {selectedRegion.label}
                </Badge>
              ) : null}
            </div>

            {image ? (
              <div className="relative bg-muted/30" style={{ aspectRatio: `${svgW} / ${svgH}` }}>
                <img
                  src={image.url}
                  alt="House exterior with material assignments"
                  className="absolute inset-0 h-full w-full object-fill"
                  draggable={false}
                  onLoad={(e) => {
                    const { naturalWidth, naturalHeight } = e.currentTarget;
                    if (naturalWidth > 0 && naturalHeight > 0) {
                      setImageRatio(naturalWidth / naturalHeight);
                    }
                  }}
                />
                <svg
                  viewBox={`0 0 ${svgW} ${svgH}`}
                  className="absolute inset-0 h-full w-full"
                  aria-label="Click any region to choose material"
                >
                  {project.regions.map((r) => {
                    const a = assignments[r.id];
                    const mat = a ? materials.find((m) => m.id === a.materialId) : undefined;
                    const fill = a?.colorChoice ?? (mat?.swatchColors?.[0] ?? REGION_TYPE_COLORS[r.type] ?? "#D97706");
                    const isSelected = r.id === selectedRegionId;
                    const isHovered = r.id === hoveredRegionId;
                    const pts = r.polygon.map((p) => `${p.x * svgW},${p.y * svgH}`).join(" ");

                    const minX = Math.min(...r.polygon.map((p) => p.x)) * svgW;
                    const minY = Math.min(...r.polygon.map((p) => p.y)) * svgH;

                    return (
                      <g
                        key={r.id}
                        className="cursor-pointer group"
                        onClick={() => setSelectedRegionId(r.id)}
                        onMouseEnter={() => setHoveredRegionId(r.id)}
                        onMouseLeave={() => setHoveredRegionId(null)}
                      >
                        <polygon
                          points={pts}
                          fill={fill}
                          fillOpacity={isSelected ? 0.55 : isHovered ? 0.45 : a ? 0.35 : 0.12}
                          stroke={isSelected ? "#2563EB" : isHovered ? "#3B82F6" : a ? fill : "#FFFFFF"}
                          strokeWidth={isSelected ? 3.5 : isHovered ? 2.5 : 1.5}
                          strokeDasharray={a ? undefined : "4 3"}
                          className="transition-all"
                        />
                        {/* overlay label tag */}
                        <g className="transition-opacity pointer-events-none" opacity={isSelected || isHovered ? 1 : 0.85}>
                          <rect
                            x={Math.max(4, minX + 4)}
                            y={Math.max(4, minY - 18)}
                            width={Math.max(r.label.length * 6.8 + 24, 60)}
                            height={16}
                            rx={3}
                            fill={isSelected ? "#2563EB" : fill}
                            opacity={0.92}
                          />
                          <text
                            x={Math.max(4, minX + 8)}
                            y={Math.max(4, minY - 6)}
                            fontSize={9.5}
                            fill="#FFFFFF"
                            fontWeight={600}
                            className="select-none"
                          >
                            {r.label.slice(0, 16)} {a ? "✓" : ""}
                          </text>
                        </g>
                      </g>
                    );
                  })}
                </svg>
              </div>
            ) : null}

            {/* material swatch summary bar */}
            <div className="p-4 border-t border-border bg-card">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Assigned Finishes</span>
                {assignedCount > 0 ? (
                  <span className="text-xs text-muted-foreground">{assignedCount} finishes selected</span>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2">
                {Object.entries(assignments).map(([regionId, a]) => {
                  const r = project.regions.find((x) => x.id === regionId);
                  const mat = materials.find((m) => m.id === a.materialId);
                  if (!r || !mat) return null;
                  const color = a.colorChoice ?? mat.swatchColors?.[0] ?? "#D97706";
                  return (
                    <button
                      key={regionId}
                      onClick={() => setSelectedRegionId(regionId)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-all ${
                        regionId === selectedRegionId
                          ? "border-primary bg-primary/10 text-primary font-medium ring-1 ring-primary"
                          : "border-border bg-secondary/60 hover:bg-secondary text-foreground"
                      }`}
                    >
                      <span className="h-3 w-3 rounded-full border border-border shadow-xs" style={{ background: color }} aria-hidden />
                      <span className="font-medium">{r.label}:</span>
                      <span className="text-muted-foreground truncate max-w-[120px]">{mat.name}</span>
                    </button>
                  );
                })}
                {assignedCount === 0 ? (
                  <p className="text-xs text-muted-foreground italic py-1">No surfaces assigned yet — click any area above to start.</p>
                ) : null}
              </div>
            </div>
          </div>

          {/* ===== right: material picker / info panel ===== */}
          <div>
            {selectedRegion ? (
              <MaterialPanel
                key={selectedRegion.id}
                region={selectedRegion}
                materials={materials}
                materialsLoading={materialsLoading}
                assignment={currentAssignment}
                material={currentMaterial}
                onSelect={(materialId) =>
                  setAssignment(selectedRegion.id, {
                    materialId,
                    customMaterialRate: null,
                    customLaborRate: null,
                    customWastagePercent: null,
                  })
                }
                onColor={(hex, name) => setAssignment(selectedRegion.id, { colorChoice: hex, colorName: name })}
                onClear={() => clearAssignment(selectedRegion.id)}
              />
            ) : (
              <div className="rounded-xl border border-dashed border-border p-8 text-center bg-card">
                <Palette className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
                <h4 className="text-sm font-semibold">Select an area</h4>
                <p className="text-xs text-muted-foreground mt-1">
                  Click any surface in the house photo or select one from the list to assign exterior materials.
                </p>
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
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card shadow-sm px-5 py-4">
          <div className="text-sm text-muted-foreground">
            {assignedCount === 0
              ? "Assign materials to at least one region to generate visual renders and estimates."
              : `${assignedCount} of ${totalRegions} region${totalRegions > 1 ? "s" : ""} designed (${progressPercent}%)`}
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button
              variant="outline"
              onClick={() => onStep("estimate")}
              disabled={assignedCount === 0}
            >
              Skip to estimate
            </Button>
            <Button onClick={() => onStep("visualize")} disabled={assignedCount === 0 || saveState === "unsaved"}>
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
  materialsLoading,
  assignment,
  material,
  onSelect,
  onColor,
  onClear,
}: {
  region: { id: string; type: string; label: string };
  materials: MaterialDTO[];
  materialsLoading?: boolean;
  assignment?: LocalAssignment;
  material?: MaterialDTO;
  onSelect: (materialId: string) => void;
  onColor: (hex: string, name: string) => void;
  onClear: () => void;
}) {
  const [category, setCategory] = useState<string>(() => {
    if (material?.category) return material.category;
    if (region.type === "BALCONY") return "GLASS_RAILING";
    if (region.type === "PILLAR") return "STONE_CLADDING";
    return "PAINT";
  });

  // All materials in the selected category
  const categoryMaterials = useMemo(
    () => materials.filter((m) => m.category === category),
    [materials, category]
  );

  return (
    <div className="space-y-4">
      {/* Target surface header */}
      <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span
                className="h-3.5 w-3.5 rounded-full border border-border"
                style={{ background: REGION_TYPE_COLORS[region.type] ?? "#57534E" }}
                aria-hidden
              />
              <h3 className="text-sm font-semibold text-foreground">{region.label}</h3>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Surface type: {REGION_TYPE_LABELS[region.type] ?? region.type}</p>
          </div>
          {assignment ? (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={onClear}
            >
              <Trash2 className="h-3.5 w-3.5 mr-1" /> Remove
            </Button>
          ) : null}
        </div>
      </div>

      {/* Currently assigned material card & color swatches */}
      {material && assignment ? (
        <div className="rounded-xl border border-primary/40 bg-primary/[0.04] p-4 space-y-3.5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-semibold tracking-wider text-primary uppercase">Active Material</span>
              <h4 className="text-sm font-semibold text-foreground">{material.name}</h4>
            </div>
            <Badge className="font-normal text-xs">{CATEGORY_LABELS[material.category]}</Badge>
          </div>

          {/* color options */}
          {material.colorOptions.length > 0 ? (
            <div className="pt-1 border-t border-border/60">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-semibold text-foreground">Select Color / Shade</p>
                {assignment.colorName ? (
                  <span className="text-xs text-primary font-medium">{assignment.colorName}</span>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label="Color options">
                {material.colorOptions.map((c) => {
                  const isSelected =
                    assignment.colorChoice?.toLowerCase() === c.hex.toLowerCase() ||
                    (!assignment.colorChoice && material.colorOptions[0]?.hex === c.hex);
                  return (
                    <button
                      key={c.hex}
                      role="radio"
                      aria-checked={isSelected}
                      title={c.name}
                      onClick={() => onColor(c.hex, c.name)}
                      className={`h-9 w-9 rounded-full border-2 transition-all relative flex items-center justify-center ${
                        isSelected
                          ? "border-primary ring-2 ring-primary ring-offset-2 ring-offset-background scale-110 shadow-sm"
                          : "border-border hover:scale-105"
                      }`}
                      style={{ background: c.hex }}
                    >
                      {isSelected ? <Check className="h-4 w-4 text-white drop-shadow-md" /> : null}
                      <span className="sr-only">{c.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Quick facts */}
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs pt-2 border-t border-border/60">
            <Fact label="Finish" value={material.finish} />
            <Fact
              label={material.coverage ? "Coverage" : "Pricing Basis"}
              value={material.coverage ? `${material.coverage} sq.ft / ${material.unit}` : `per ${material.unit}`}
            />
            <Fact label="Material Rate" value={`${formatINR(material.materialRate)} / ${material.unit}`} />
            <Fact
              label="Labor Rate"
              value={
                material.laborBasis === "per_sqft"
                  ? `${formatINR(material.laborRate)}/sq.ft`
                  : material.laborBasis === "per_rft"
                    ? `${formatINR(material.laborRate)}/r.ft`
                    : `${formatINR(material.laborRate)}/${material.unit}`
              }
            />
            <Fact label="Wastage Allowance" value={`${material.wastagePercent}%`} />
            <Fact label="Durability" value={`${material.durabilityRating}/5 Rating`} />
          </dl>

          {/* collapsible full details */}
          <details className="group text-xs pt-1">
            <summary className="cursor-pointer font-medium text-primary flex items-center gap-1 hover:underline">
              <Info className="h-3.5 w-3.5" aria-hidden /> Detailed material profile &amp; tips
            </summary>
            <div className="mt-2.5 space-y-2.5 text-muted-foreground p-3 rounded-lg bg-card border border-border/80">
              <p>{material.description}</p>
              <div>
                <p className="font-semibold text-foreground">Recommended usage</p>
                <p className="mt-0.5">{material.recommendedUsage}</p>
              </div>
              <div>
                <p className="font-semibold text-foreground">Key advantages</p>
                <ul className="mt-0.5 space-y-0.5">
                  {material.advantages.map((a) => (
                    <li key={a} className="flex gap-1.5 items-start">
                      <Check className="h-3 w-3 mt-0.5 text-emerald-600 shrink-0" />
                      <span>{a}</span>
                    </li>
                  ))}
                </ul>
              </div>
              {material.limitations.length > 0 ? (
                <div>
                  <p className="font-semibold text-foreground">Good to know</p>
                  <ul className="mt-0.5 space-y-0.5">
                    {material.limitations.map((l) => (
                      <li key={l} className="flex gap-1.5 items-start">
                        <span className="text-amber-500 font-bold">·</span>
                        <span>{l}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          </details>
        </div>
      ) : null}

      {/* Category selector tabs with icons */}
      <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
        <div className="px-4 pt-3.5 pb-2 border-b border-border bg-muted/20 flex items-center justify-between">
          <h4 className="text-sm font-semibold flex items-center gap-1.5">
            <Palette className="h-4 w-4 text-primary" /> Choose Material Category
          </h4>
          <span className="text-xs text-muted-foreground">
            {materialsLoading && categoryMaterials.length === 0 ? (
              <span className="inline-flex items-center gap-1.5 text-primary">
                <Loader2 className="h-3 w-3 animate-spin" /> Loading…
              </span>
            ) : (
              `${categoryMaterials.length} options`
            )}
          </span>
        </div>

        {/* Category tabs */}
        <div className="p-3 border-b border-border bg-card/60">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5" role="tablist" aria-label="Material categories">
            {CATEGORY_ORDER.map((c) => {
              const Icon = CATEGORY_ICONS[c] ?? Palette;
              const isSelected = category === c;
              const isRecommended = materials.some(
                (m) => m.category === c && m.suitableSurfaces.includes(region.type)
              );

              return (
                <button
                  key={c}
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setCategory(c)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-all text-left relative ${
                    isSelected
                      ? "bg-primary text-primary-foreground shadow-sm font-semibold"
                      : "bg-secondary/70 hover:bg-secondary text-secondary-foreground hover:text-foreground"
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 shrink-0 ${isSelected ? "text-primary-foreground" : "text-primary"}`} />
                  <span className="truncate">{CATEGORY_LABELS[c]}</span>
                  {isRecommended && !isSelected ? (
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0 ml-auto" title="Recommended for this surface" />
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        {/* Material items list */}
        <div className="p-3">
          <ul className="space-y-2 max-h-[420px] overflow-y-auto scrollbar-thin pr-1">
            {materialsLoading && categoryMaterials.length === 0 ? (
              <li className="space-y-3 py-1">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="rounded-xl border border-border/80 overflow-hidden bg-card animate-pulse">
                    <div className="h-16 w-full bg-muted/60" />
                    <div className="p-3 space-y-2">
                      <div className="flex justify-between items-center">
                        <div className="h-3.5 bg-muted rounded w-2/5" />
                        <div className="h-6 bg-muted/80 rounded w-14" />
                      </div>
                      <div className="h-2.5 bg-muted/60 rounded w-3/5" />
                      <div className="flex justify-between items-center pt-1">
                        <div className="h-3 bg-muted rounded w-16" />
                        <div className="flex gap-1">
                          {[1, 2, 3].map((i) => (
                            <div key={i} className="h-4 w-4 rounded-full bg-muted" />
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </li>
            ) : null}

            {categoryMaterials.map((m) => {
              const isAssigned = assignment?.materialId === m.id;
              const isSuitable = m.suitableSurfaces.includes(region.type);

              return (
                <li key={m.id}>
                  <div
                    className={`rounded-xl border overflow-hidden transition-all cursor-pointer group ${
                      isAssigned
                        ? "border-primary shadow-sm ring-1 ring-primary/40"
                        : "border-border hover:border-primary/40 hover:shadow-sm"
                    }`}
                    onClick={() => onSelect(m.id)}
                  >
                    {/* Material Visual Preview Banner */}
                    <MaterialPreviewBanner
                      swatchColors={m.swatchColors}
                      category={m.category}
                      finish={m.finish}
                      isAssigned={isAssigned}
                    />

                    {/* Info row */}
                    <div className={`px-3 py-2.5 ${
                      isAssigned ? "bg-primary/[0.04]" : "bg-card group-hover:bg-muted/30"
                    }`}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-xs font-semibold text-foreground truncate">{m.name}</p>
                            {isSuitable ? (
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-emerald-500/10 text-emerald-700 border-emerald-500/20 shrink-0">
                                Recommended
                              </Badge>
                            ) : null}
                          </div>
                          <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-1">{m.finish} · {m.description}</p>
                        </div>
                        <Button
                          size="sm"
                          variant={isAssigned ? "default" : "outline"}
                          className="h-7 text-xs px-2.5 rounded-md shrink-0"
                          onClick={(e) => { e.stopPropagation(); onSelect(m.id); }}
                        >
                          {isAssigned ? (
                            <><Check className="h-3 w-3 mr-1" /> Applied</>
                          ) : "Apply"}
                        </Button>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between">
                        <span className="text-xs font-semibold text-foreground">
                          {formatINR(m.materialRate)}
                          <span className="text-[11px] font-normal text-muted-foreground">/{m.unit}</span>
                        </span>
                        {/* Color swatches row */}
                        <div className="flex gap-1">
                          {m.swatchColors.slice(0, 6).map((hex, idx) => (
                            <span
                              key={idx}
                              className="h-4 w-4 rounded-full border border-border/60 shadow-xs"
                              style={{ background: hex }}
                              title={hex}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}

            {!materialsLoading && categoryMaterials.length === 0 ? (
              <li className="py-8 text-center text-xs text-muted-foreground">
                No materials currently found in this category.
              </li>
            ) : null}
          </ul>
        </div>
      </div>
    </div>
  );
}

// ============ Material visual preview banner ============
// Generates a rich CSS-only texture/pattern preview for each material category.
function MaterialPreviewBanner({
  swatchColors,
  category,
  finish,
  isAssigned,
}: {
  swatchColors: string[];
  category: string;
  finish: string;
  isAssigned: boolean;
}) {
  const primary = swatchColors[0] ?? "#D6C4A8";
  const secondary = swatchColors[1] ?? swatchColors[0] ?? "#BCA98E";
  const tertiary = swatchColors[2] ?? swatchColors[0] ?? "#A89070";

  const cat = category.toUpperCase();

  const gradientStyle = (): React.CSSProperties => {
    switch (cat) {
      case "STONE_CLADDING":
        // Stacked stone rows
        return {
          background: `repeating-linear-gradient(
            180deg,
            ${primary} 0px, ${primary} 18px,
            ${tertiary}55 18px, ${tertiary}55 20px,
            ${secondary} 20px, ${secondary} 38px,
            ${tertiary}55 38px, ${tertiary}55 40px
          )`,
        };
      case "TILES":
        // Grid tiles
        return {
          backgroundImage: `
            linear-gradient(${primary}ff 0 100%),
            repeating-linear-gradient(90deg, ${tertiary}60 0px, ${tertiary}60 2px, transparent 2px, transparent 36px),
            repeating-linear-gradient(180deg, ${tertiary}60 0px, ${tertiary}60 2px, transparent 2px, transparent 36px)
          `,
          backgroundBlendMode: "normal, overlay, overlay",
        };
      case "TEXTURE":
        // Soft stipple noise approximation
        return {
          background: `radial-gradient(ellipse at 20% 30%, ${secondary}80 0%, transparent 55%),
            radial-gradient(ellipse at 75% 60%, ${tertiary}80 0%, transparent 50%),
            radial-gradient(ellipse at 50% 50%, ${primary} 0%, ${secondary} 100%)`,
        };
      case "GLASS_RAILING":
        return {
          background: `linear-gradient(135deg, ${primary}50 0%, ${secondary}90 40%, ${primary}40 70%, ${tertiary}70 100%)`,
          backdropFilter: "blur(2px)",
        };
      case "METAL_RAILING":
        // Vertical balusters
        return {
          background: `repeating-linear-gradient(
            90deg,
            ${primary} 0px, ${primary} 6px,
            transparent 6px, transparent 20px
          )`,
          backgroundColor: tertiary + "30",
        };
      case "PANELS":
        // Horizontal panels with shadow gap
        return {
          background: `repeating-linear-gradient(
            180deg,
            ${primary} 0px, ${primary} 28px,
            ${tertiary}80 28px, ${tertiary}80 30px
          )`,
        };
      default: // PAINT
        // Smooth gradient with slight sheen
        return {
          background: finish.toLowerCase() === "gloss"
            ? `linear-gradient(135deg, ${secondary} 0%, ${primary} 40%, #ffffff50 55%, ${primary} 70%, ${tertiary} 100%)`
            : `linear-gradient(160deg, ${secondary} 0%, ${primary} 55%, ${tertiary} 100%)`,
        };
    }
  };

  return (
    <div
      className={`relative h-16 w-full transition-all ${
        isAssigned ? "opacity-100" : "opacity-90 group-hover:opacity-100"
      }`}
      style={gradientStyle()}
      aria-hidden
    >
      {/* Finish sheen overlay */}
      {finish.toLowerCase() === "gloss" ? (
        <div className="absolute inset-0 bg-gradient-to-br from-white/30 via-transparent to-transparent" />
      ) : finish.toLowerCase() === "satin" ? (
        <div className="absolute inset-0 bg-gradient-to-br from-white/15 via-transparent to-transparent" />
      ) : null}
      {/* Applied checkmark overlay */}
      {isAssigned ? (
        <div className="absolute inset-0 flex items-center justify-center bg-primary/20">
          <div className="bg-primary rounded-full p-1.5 shadow-md">
            <Check className="h-4 w-4 text-white" />
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted-foreground text-[11px]">{label}</dt>
      <dd className="font-semibold text-foreground mt-0.5 text-xs">{value}</dd>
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
