"use client";

// Step 3 — Structure detection + region review/correction editor.
// SVG overlay with: select, move, resize (vertex drag), add vertex, add region,
// rename, retype, delete, accept/reject, undo/redo, reset, save.
// All edits persist via bulk PUT; user corrections survive project reloads.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, ApiError } from "@/lib/client/api";
import type { ProjectDetailDTO, RegionDTO } from "@/lib/client/types";
import { REGION_TYPE_LABELS, REGION_TYPE_COLORS } from "@/lib/client/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Undo2, Redo2, Plus, Trash2, RotateCcw, Save, Loader2, ArrowRight, ScanSearch,
  MousePointer2, Square, Check, Eye, EyeOff, MapPin,
} from "lucide-react";

type Point = { x: number; y: number };
type EditableRegion = Omit<RegionDTO, "polygon" | "confidence" | "areaRatio"> & {
  polygon: Point[];
  confidence: number;
  areaRatio: number;
};

const TYPES = Object.keys(REGION_TYPE_LABELS);

export function RegionEditorStep({
  project,
  onStep,
  refetch,
}: {
  project: ProjectDetailDTO;
  onStep: (step: string) => void;
  refetch: () => void;
}) {
  const image = project.images.find((i) => i.kind === "ORIGINAL");
  const [regions, setRegions] = useState<EditableRegion[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [future, setFuture] = useState<string[]>([]);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [detectNote, setDetectNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [addMode, setAddMode] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<null | {
    kind: "region" | "vertex" | "newRect";
    regionId?: string;
    vertexIndex?: number;
    startPoint: Point;
    origPolygon: Point[];
  }>(null);

  const [imageRatio, setImageRatio] = useState<number | null>(null);

  // load regions from server once per entry
  useEffect(() => {
    if (!loaded) {
      setRegions(project.regions.map((r) => ({ ...r, polygon: r.polygon.map((p) => ({ ...p })) })));
      setLoaded(true);
    }
  }, [project.regions, loaded]);

  const svgW = 1000;
  const svgH = imageRatio
    ? Math.round(1000 / imageRatio)
    : image?.width && image.height
      ? Math.round((1000 * image.height) / image.width)
      : 700;

  const toSVG = useCallback(
    (clientX: number, clientY: number): Point => {
      const el = svgRef.current;
      if (!el) return { x: 0, y: 0 };
      const rect = el.getBoundingClientRect();
      return {
        x: ((clientX - rect.left) / rect.width) * svgW,
        y: ((clientY - rect.top) / rect.height) * svgH,
      };
    },
    [svgW, svgH]
  );

  const snapshot = useCallback(() => {
    setHistory((h) => [...h.slice(-30), JSON.stringify(regions)]);
    setFuture([]);
    setDirty(true);
  }, [regions]);

  const applyPolygon = (regionId: string, polygon: Point[]) => {
    setRegions((rs) => rs.map((r) => (r.id === regionId ? { ...r, polygon } : r)));
  };

  // ---------- undo / redo ----------
  const undo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setFuture((f) => [JSON.stringify(regions), ...f]);
    setRegions(JSON.parse(prev));
  };
  const redo = () => {
    if (future.length === 0) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setHistory((h) => [...h, JSON.stringify(regions)]);
    setRegions(JSON.parse(next));
  };

  // ---------- pointer interaction ----------
  const onPointerDownRegion = (e: React.PointerEvent, region: EditableRegion) => {
    if (addMode) return;
    e.stopPropagation();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    setSelectedId(region.id);
    snapshot();
    dragRef.current = {
      kind: "region",
      regionId: region.id,
      startPoint: toSVG(e.clientX, e.clientY),
      origPolygon: region.polygon.map((p) => ({ ...p })),
    };
  };

  const onPointerDownVertex = (e: React.PointerEvent, region: EditableRegion, index: number) => {
    e.stopPropagation();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    snapshot();
    dragRef.current = {
      kind: "vertex",
      regionId: region.id,
      vertexIndex: index,
      startPoint: toSVG(e.clientX, e.clientY),
      origPolygon: region.polygon.map((p) => ({ ...p })),
    };
  };

  const onPointerDownMidpoint = (e: React.PointerEvent, region: EditableRegion, index: number) => {
    e.stopPropagation();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    snapshot();
    // insert a new vertex at midpoint position, then drag it
    const orig = region.polygon.map((p) => ({ ...p }));
    const a = orig[index];
    const b = orig[(index + 1) % orig.length];
    orig.splice(index + 1, 0, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    applyPolygon(region.id, orig);
    dragRef.current = {
      kind: "vertex",
      regionId: region.id,
      vertexIndex: index + 1,
      startPoint: toSVG(e.clientX, e.clientY),
      origPolygon: orig,
    };
  };

  const onPointerDownCanvas = (e: React.PointerEvent) => {
    if (!addMode) {
      setSelectedId(null);
      return;
    }
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const p = toSVG(e.clientX, e.clientY);
    setSelectedId(null);
    dragRef.current = { kind: "newRect", startPoint: p, origPolygon: [p] };
    // preview region while dragging
    const tempId = `new_${Date.now()}`;
    setRegions((rs) => [
      ...rs,
      {
        id: tempId,
        projectId: project.project.id,
        type: "WALL",
        label: "New region",
        polygon: [p, { ...p }, { ...p }, { ...p }],
        confidence: 1,
        areaRatio: 0,
        accepted: true,
        source: "manual",
        sortOrder: rs.length,
      },
    ]);
    setSelectedId(tempId);
    dragRef.current = { kind: "newRect", regionId: tempId, startPoint: p, origPolygon: [p, p, p, p] };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    const p = toSVG(e.clientX, e.clientY);
    const dx = (p.x - drag.startPoint.x) / svgW;
    const dy = (p.y - drag.startPoint.y) / svgH;

    if (drag.kind === "region" && drag.regionId) {
      applyPolygon(
        drag.regionId,
        drag.origPolygon.map((pt) => ({
          x: Math.min(1, Math.max(0, pt.x + dx)),
          y: Math.min(1, Math.max(0, pt.y + dy)),
        }))
      );
    } else if (drag.kind === "vertex" && drag.regionId && drag.vertexIndex !== undefined) {
      const poly = drag.origPolygon.map((pt) => ({ ...pt }));
      poly[drag.vertexIndex] = { x: Math.min(1, Math.max(0, p.x / svgW)), y: Math.min(1, Math.max(0, p.y / svgH)) };
      applyPolygon(drag.regionId, poly);
    } else if (drag.kind === "newRect" && drag.regionId) {
      const x1 = drag.startPoint.x / svgW;
      const y1 = drag.startPoint.y / svgH;
      const x2 = p.x / svgW;
      const y2 = p.y / svgH;
      applyPolygon(drag.regionId, [
        { x: x1, y: y1 },
        { x: x2, y: y1 },
        { x: x2, y: y2 },
        { x: x1, y: y2 },
      ]);
    }
  };

  const onPointerUp = () => {
    if (dragRef.current?.kind === "newRect") {
      setAddMode(false);
    }
    dragRef.current = null;
  };

  // keyboard: delete selected
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT" || (e.target as HTMLElement)?.tagName === "TEXTAREA") return;
      if ((e.key === "Delete" || e.key === "Backspace") && selectedId) {
        deleteRegion(selectedId);
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === "y" || (e.key === "z" && e.shiftKey))) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId, regions, history, future]);

  // ---------- region ops ----------
  const deleteRegion = (id: string) => {
    snapshot();
    setRegions((rs) => rs.filter((r) => r.id !== id));
    if (selectedId === id) setSelectedId(null);
  };

  const updateRegion = (id: string, patch: Partial<EditableRegion>) => {
    snapshot();
    setRegions((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const addRegionCenter = () => {
    snapshot();
    const id = `new_${Date.now()}`;
    setRegions((rs) => [
      ...rs,
      {
        id,
        projectId: project.project.id,
        type: "WALL",
        label: `Region ${rs.length + 1}`,
        polygon: [
          { x: 0.35, y: 0.3 },
          { x: 0.65, y: 0.3 },
          { x: 0.65, y: 0.7 },
          { x: 0.35, y: 0.7 },
        ],
        confidence: 1,
        areaRatio: 0.12,
        accepted: true,
        source: "manual",
        sortOrder: rs.length,
      },
    ]);
    setSelectedId(id);
  };

  // ---------- AI detection ----------
  const runDetection = async () => {
    setError(null);
    setDetecting(true);
    try {
      const res = await api.post<{ regions: EditableRegion[]; detector: string; note: string }>(
        `/api/projects/${project.project.id}/detect`
      );
      if (res.regions && res.regions.length > 0) {
        setRegions(res.regions.map((r) => ({ ...r, polygon: r.polygon.map((p) => ({ ...p })) })));
        setSelectedId(res.regions[0]?.id ?? null);
      }
      setDetectNote(res.note);
      setHistory([]);
      setFuture([]);
      setDirty(false);
      setLoaded(true);
      await refetch();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Detection failed. Please try again.");
    } finally {
      setDetecting(false);
    }
  };

  const resetDetection = async () => {
    setResetOpen(false);
    setDetecting(true);
    setError(null);
    try {
      const res = await api.post<{ regions: EditableRegion[]; detector: string; note: string }>(
        `/api/projects/${project.project.id}/detect`
      );
      if (res.regions && res.regions.length > 0) {
        setRegions(res.regions.map((r) => ({ ...r, polygon: r.polygon.map((p) => ({ ...p })) })));
        setSelectedId(res.regions[0]?.id ?? null);
      }
      setDetectNote(res.note);
      setHistory([]);
      setFuture([]);
      setDirty(false);
      setLoaded(true);
      await refetch();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Reset failed. Please try again.");
    } finally {
      setDetecting(false);
    }
  };

  // ---------- save ----------
  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.put(`/api/projects/${project.project.id}/regions`, {
        regions: regions.map((r) => ({
          id: r.id.startsWith("new_") ? undefined : r.id,
          type: r.type,
          label: r.label,
          polygon: r.polygon,
          accepted: r.accepted,
          confidence: r.confidence,
        })),
      });
      await refetch();
      setLoaded(false);
      setDirty(false);
      setHistory([]);
      setFuture([]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save your changes. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const selected = regions.find((r) => r.id === selectedId) ?? null;
  const canContinue = regions.length > 0 && !dirty;

  if (!image) {
    return (
      <div className="max-w-md mx-auto mt-16 rounded-xl border border-dashed border-border bg-card/50 p-10 text-center">
        <h2 className="font-display text-xl font-semibold">No photo yet</h2>
        <p className="mt-2 text-sm text-muted-foreground">Upload your house photo first.</p>
        <Button className="mt-5" onClick={() => onStep("upload")}>Go to upload</Button>
      </div>
    );
  }

  // detection CTA when no regions exist
  if (regions.length === 0 && !detecting && !dirty) {
    return (
      <div className="max-w-2xl mx-auto">
        <div className="text-center">
          <h2 className="font-display text-2xl sm:text-3xl font-semibold">Map your home&rsquo;s exterior</h2>
          <p className="mt-2 text-muted-foreground">
            The AI identifies walls, windows, balcony, pillars and more. You&rsquo;ll be able to correct everything it finds.
          </p>
        </div>
        <div className="mt-8 rounded-2xl border border-border bg-card overflow-hidden">
          <img src={image.url} alt="Your house exterior" className="w-full aspect-[16/10] object-cover" />
          <div className="p-6 text-center">
            {detecting ? (
              <>
                <Loader2 className="mx-auto h-7 w-7 animate-spin text-primary" aria-hidden />
                <p className="mt-3 font-medium">Detecting exterior structure…</p>
                <p className="mt-1 text-sm text-muted-foreground">Finding walls, windows, balcony and pillars — this usually takes 10–30 seconds.</p>
              </>
            ) : (
              <>
                <Button size="lg" onClick={runDetection}>
                  <ScanSearch className="h-4 w-4 mr-2" aria-hidden /> Detect exterior structure
                </Button>
                {detectNote ? <p className="mt-3 text-sm text-muted-foreground">{detectNote}</p> : null}
                {error ? (
                  <p className="mt-3 text-sm text-destructive" role="alert">{error}</p>
                ) : null}
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      {/* header row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold">Review &amp; correct the region map</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Drag regions or corners to fix the AI&rsquo;s work. Everything you change here drives measurements and costs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={undo} disabled={history.length === 0 || saving} aria-label="Undo">
            <Undo2 className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline ml-1.5">Undo</span>
          </Button>
          <Button variant="outline" size="sm" onClick={redo} disabled={future.length === 0 || saving} aria-label="Redo">
            <Redo2 className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline ml-1.5">Redo</span>
          </Button>
          <Button
            variant={addMode ? "default" : "outline"}
            size="sm"
            onClick={() => setAddMode((m) => !m)}
            aria-pressed={addMode}
          >
            {addMode ? <MousePointer2 className="h-4 w-4 mr-1.5" aria-hidden /> : <Plus className="h-4 w-4 mr-1.5" aria-hidden />}
            {addMode ? "Draw on image…" : "Add region"}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setResetOpen(true)} disabled={detecting || saving}>
            <RotateCcw className={`h-4 w-4 mr-1.5 ${detecting ? "animate-spin" : ""}`} aria-hidden />
            {detecting ? "Refreshing…" : "Reset & Re-detect"}
          </Button>
          <Button size="sm" onClick={save} disabled={!dirty || saving}>
            {saving ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" aria-hidden /> : <Save className="h-4 w-4 mr-1.5" aria-hidden />}
            {dirty ? "Save changes" : "Saved"}
          </Button>
        </div>
      </div>

      {detecting ? (
        <div className="mt-4 flex items-center gap-2.5 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm" role="status">
          <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden />
          Re-detecting exterior structure… your current view will refresh automatically.
        </div>
      ) : null}

      {error ? (
        <div className="mt-4 rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive" role="alert">
          {error}
        </div>
      ) : null}

      <div className="mt-5 grid lg:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
        {/* ============ canvas ============ */}
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="relative" style={{ aspectRatio: `${svgW} / ${svgH}` }}>
            <img
              src={image.url}
              alt="Your house with detected regions"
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
              ref={svgRef}
              viewBox={`0 0 ${svgW} ${svgH}`}
              className={`absolute inset-0 h-full w-full ${addMode ? "cursor-crosshair" : ""}`}
              onPointerDown={onPointerDownCanvas}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              aria-label="Region editor: drag regions to move, drag handles to resize"
            >
              {regions.map((r) => {
                const isSelected = r.id === selectedId;
                const color = REGION_TYPE_COLORS[r.type] ?? "#57534E";
                const pts = r.polygon.map((p) => `${p.x * svgW},${p.y * svgH}`).join(" ");
                return (
                  <g key={r.id}>
                    <polygon
                      points={pts}
                      fill={color}
                      fillOpacity={isSelected ? 0.28 : r.accepted ? 0.14 : 0.05}
                      stroke={color}
                      strokeWidth={isSelected ? 3 : r.accepted ? 2 : 1.5}
                      strokeDasharray={r.accepted ? undefined : "6 4"}
                      className={addMode ? "" : "cursor-move"}
                      onPointerDown={(e) => onPointerDownRegion(e, r)}
                    />
                    {/* label chip */}
                    <g
                      onPointerDown={(e) => onPointerDownRegion(e, r)}
                      className="cursor-move"
                    >
                      <rect
                        x={Math.min(...r.polygon.map((p) => p.x)) * svgW + 2}
                        y={Math.min(...r.polygon.map((p) => p.y)) * svgH - 20}
                        width={Math.max(r.label.length * 7.2 + 46, 70)}
                        height={18}
                        rx={4}
                        fill={color}
                        opacity={isSelected ? 1 : 0.92}
                      />
                      <text
                        x={Math.min(...r.polygon.map((p) => p.x)) * svgW + 8}
                        y={Math.min(...r.polygon.map((p) => p.y)) * svgH - 7}
                        fontSize={11}
                        fill="white"
                        className="select-none pointer-events-none"
                        style={{ fontWeight: 600 }}
                      >
                        {r.label.slice(0, 16)} · {Math.round(r.confidence * 100)}%
                      </text>
                    </g>
                    {/* vertex handles when selected */}
                    {isSelected
                      ? r.polygon.map((p, i) => {
                          const next = r.polygon[(i + 1) % r.polygon.length];
                          return (
                            <g key={i}>
                              {/* midpoint add handle */}
                              <circle
                                cx={((p.x + next.x) / 2) * svgW}
                                cy={((p.y + next.y) / 2) * svgH}
                                r={5}
                                fill="white"
                                stroke={color}
                                strokeWidth={2}
                                className="cursor-copy"
                                onPointerDown={(e) => onPointerDownMidpoint(e, r, i)}
                              >
                                <title>Add point here</title>
                              </circle>
                              {/* vertex handle */}
                              <circle
                                cx={p.x * svgW}
                                cy={p.y * svgH}
                                r={7}
                                fill={color}
                                stroke="white"
                                strokeWidth={2}
                                className="cursor-grab"
                                onPointerDown={(e) => onPointerDownVertex(e, r, i)}
                              >
                                <title>Drag to reshape</title>
                              </circle>
                            </g>
                          );
                        })
                      : null}
                  </g>
                );
              })}
            </svg>
          </div>
          {/* legend */}
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
            {TYPES.map((t) => (
              <span key={t} className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ background: REGION_TYPE_COLORS[t] }} aria-hidden />
                {REGION_TYPE_LABELS[t]}
              </span>
            ))}
          </div>
        </div>

        {/* ============ side panel ============ */}
        <div className="space-y-4">
          {/* selected region editor */}
          {selected ? (
            <div className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-primary" aria-hidden /> Edit region
                </h3>
                <div className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => updateRegion(selected.id, { accepted: !selected.accepted })}
                    aria-label={selected.accepted ? "Reject region" : "Accept region"}
                    title={selected.accepted ? "Exclude from measurements" : "Include in measurements"}
                  >
                    {selected.accepted ? <Eye className="h-4 w-4" aria-hidden /> : <EyeOff className="h-4 w-4 text-muted-foreground" aria-hidden />}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-destructive hover:text-destructive"
                    onClick={() => deleteRegion(selected.id)}
                    aria-label="Delete region"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </Button>
                </div>
              </div>
              <div className="mt-3 space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="region-label" className="text-xs">Name</Label>
                  <Input
                    id="region-label"
                    value={selected.label}
                    onChange={(e) => updateRegion(selected.id, { label: e.target.value })}
                    maxLength={60}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Type</Label>
                  <Select value={selected.type} onValueChange={(v) => updateRegion(selected.id, { type: v })}>
                    <SelectTrigger aria-label="Region type"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {TYPES.map((t) => (
                        <SelectItem key={t} value={t}>{REGION_TYPE_LABELS[t]}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <p className="text-xs text-muted-foreground">
                  AI confidence: {Math.round(selected.confidence * 100)}% ·{" "}
                  {selected.accepted ? "included in estimates" : "excluded from estimates"}
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-border bg-card/50 p-4 text-sm text-muted-foreground">
              Select a region on the image to rename, retype or reshape it. Drag its corners to adjust the shape,
              or click the small white dots on edges to add points.
            </div>
          )}

          {/* region list */}
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-border">
              <h3 className="text-sm font-semibold">Regions ({regions.length})</h3>
              <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={addRegionCenter}>
                <Plus className="h-3.5 w-3.5 mr-1" aria-hidden /> Add
              </Button>
            </div>
            <ul className="max-h-80 overflow-y-auto scrollbar-thin divide-y divide-border/70">
              {regions.map((r) => (
                <li
                  key={r.id}
                  className={`flex items-center gap-2.5 px-4 py-2.5 cursor-pointer transition-colors ${
                    r.id === selectedId ? "bg-primary/5" : "hover:bg-secondary/50"
                  }`}
                  onClick={() => setSelectedId(r.id)}
                >
                  <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: REGION_TYPE_COLORS[r.type] ?? "#57534E" }} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">{r.label}</p>
                    <p className="text-xs text-muted-foreground">{REGION_TYPE_LABELS[r.type]}</p>
                  </div>
                  <Badge variant="outline" className="shrink-0 font-normal text-[10px]">
                    {Math.round(r.confidence * 100)}%
                  </Badge>
                  {!r.accepted ? <EyeOff className="h-3.5 w-3.5 text-muted-foreground" aria-hidden /> : null}
                </li>
              ))}
            </ul>
          </div>

          {/* continue */}
          <div className="flex flex-col gap-2">
            {dirty ? (
              <p className="text-xs text-amber-700 bg-amber-500/10 rounded-md px-3 py-2" role="status">
                You have unsaved changes — save them before continuing.
              </p>
            ) : null}
            <Button
              className="w-full"
              disabled={!canContinue}
              onClick={() => onStep("design")}
            >
              Continue to design studio <ArrowRight className="h-4 w-4 ml-1.5" aria-hidden />
            </Button>
            <Button variant="ghost" className="w-full text-xs text-muted-foreground" onClick={runDetection} disabled={detecting}>
              Re-run AI detection (replaces current regions)
            </Button>
          </div>
        </div>
      </div>

      {/* reset confirm */}
      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Reset to AI detection?</DialogTitle>
            <DialogDescription>
              This discards all your manual corrections and re-runs automatic detection from scratch. Your current
              region edits cannot be recovered.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setResetOpen(false)} disabled={detecting}>Cancel</Button>
            <Button variant="destructive" onClick={resetDetection} disabled={detecting}>
              {detecting ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" aria-hidden /> : null}
              {detecting ? "Re-detecting…" : "Reset & re-detect"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
