"use client";

// Step 7/8 — Estimation dashboard + rate editor + design comparison + PDF report.
// The backend is the source of truth: rate edits are saved as assignment-level
// overrides, then the calculate endpoint recomputes everything.

import { useEffect, useMemo, useRef, useState } from "react";
import { api, ApiError } from "@/lib/client/api";
import type { EstimateDTO, MaterialDTO, MeasurementsDTO, ProjectDetailDTO } from "@/lib/client/types";
import { CATEGORY_LABELS, formatINR, formatINRShort, formatArea, CONFIDENCE_LABELS } from "@/lib/client/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { useQuery } from "@tanstack/react-query";
import {
  Calculator, Loader2, ArrowRight, FileText, Download, Pencil, Check, X, Info,
  Columns2, Star, TrendingUp, TrendingDown, Equal, RefreshCw, IndianRupee, Ruler, Layers,
} from "lucide-react";

type Tab = "estimate" | "compare" | "report";

export function EstimateStep({
  project,
  onStep,
  refetch,
  initialTab = "estimate",
}: {
  project: ProjectDetailDTO;
  onStep: (step: string) => void;
  refetch: () => void;
  initialTab?: string;
}) {
  const [tab, setTab] = useState<Tab>(initialTab === "report" ? "report" : initialTab === "compare" ? "compare" : "estimate");
  const [activeDesignId, setActiveDesignId] = useState<string>(
    project.designs.find((d) => d.isPreferred)?.id ?? project.designs[0]?.id ?? ""
  );
  const design = project.designs.find((d) => d.id === activeDesignId) ?? project.designs[0] ?? null;

  if (project.designs.length === 0 || !design) {
    return (
      <div className="max-w-md mx-auto mt-16 rounded-xl border border-dashed border-border bg-card/50 p-10 text-center">
        <h2 className="font-display text-xl font-semibold">Nothing to estimate yet</h2>
        <p className="mt-2 text-sm text-muted-foreground">Assign materials in the design studio first.</p>
        <Button className="mt-5" onClick={() => onStep("design")}>Go to design studio</Button>
      </div>
    );
  }

  return (
    <div>
      {/* design selector + tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold">Cost estimate</h2>
          <p className="mt-1 text-sm text-muted-foreground">Transparent quantities, wastage and rates — edit anything and recalculate.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {project.designs.map((d) => (
            <button
              key={d.id}
              onClick={() => setActiveDesignId(d.id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                d.id === design.id ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground hover:bg-secondary/70"
              }`}
              aria-pressed={d.id === design.id}
            >
              {d.isPreferred ? <Star className="h-3 w-3 fill-current" aria-hidden /> : null}
              {d.name.length > 20 ? `${d.name.slice(0, 20)}…` : d.name}
              {d.estimate ? <span className="opacity-80">· {formatINRShort(d.estimate.grandTotal)}</span> : null}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 flex gap-1.5 border-b border-border" role="tablist" aria-label="Estimate views">
        {([["estimate", "Breakdown", Calculator], ["compare", "Compare designs", Columns2], ["report", "Report", FileText]] as Array<[Tab, string, typeof Calculator]>).map(([key, label, Icon]) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors ${
              tab === key ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden /> {label}
          </button>
        ))}
      </div>

      {tab === "estimate" ? <EstimateBreakdown project={project} designId={design.id} refetch={refetch} onStep={onStep} /> : null}
      {tab === "compare" ? <CompareDesigns project={project} refetch={refetch} /> : null}
      {tab === "report" ? <ReportPanel project={project} designId={design.id} refetch={refetch} /> : null}
    </div>
  );
}

// ================= breakdown + rate editor =================

function EstimateBreakdown({
  project,
  designId,
  refetch,
  onStep,
}: {
  project: ProjectDetailDTO;
  designId: string;
  refetch: () => void;
  onStep: (step: string) => void;
}) {
  const design = project.designs.find((d) => d.id === designId)!;
  const [estimate, setEstimate] = useState<EstimateDTO | null>(null);
  const [prevTotal, setPrevTotal] = useState<number | null>(null);
  const [measurements, setMeasurements] = useState<MeasurementsDTO | null>(null);
  const [calculating, setCalculating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingRate, setEditingRate] = useState<string | null>(null); // item regionId
  const [rateDraft, setRateDraft] = useState<{ materialRate: string; laborRate: string; wastage: string }>({ materialRate: "", laborRate: "", wastage: "" });

  const load = async (showLoader = true) => {
    if (showLoader) setCalculating(true);
    setError(null);
    try {
      const res = await api.post<{ estimate: EstimateDTO; measurements: MeasurementsDTO }>(`/api/designs/${designId}/calculate`);
      setPrevTotal(estimate?.grandTotal ?? null);
      setEstimate(res.estimate);
      setMeasurements(res.measurements);
      await refetch();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Calculation failed. Please try again.");
    } finally {
      setCalculating(false);
    }
  };

  useEffect(() => {
    load();
  }, [designId]);

  // category totals
  const categoryTotals = useMemo(() => {
    const map = new Map<string, { materialCost: number; laborCost: number; subtotal: number; count: number }>();
    for (const it of estimate?.items ?? []) {
      const cur = map.get(it.materialCategory) ?? { materialCost: 0, laborCost: 0, subtotal: 0, count: 0 };
      cur.materialCost += it.materialCost;
      cur.laborCost += it.laborCost;
      cur.subtotal += it.subtotal;
      cur.count++;
      map.set(it.materialCategory, cur);
    }
    return Array.from(map.entries());
  }, [estimate]);

  const startEdit = (regionId: string) => {
    const it = estimate?.items.find((i) => i.regionId === regionId);
    if (!it) return;
    setEditingRate(regionId);
    setRateDraft({
      materialRate: String(it.materialRate),
      laborRate: String(it.laborRate),
      wastage: String(it.wastagePercent),
    });
  };

  const saveRate = async () => {
    if (!editingRate || !design) return;
    const materialRate = Number(rateDraft.materialRate);
    const laborRate = Number(rateDraft.laborRate);
    const wastage = Number(rateDraft.wastage);
    if (Number.isNaN(materialRate) || materialRate < 0 || Number.isNaN(laborRate) || laborRate < 0) {
      setError("Rates must be zero or positive numbers.");
      return;
    }
    if (Number.isNaN(wastage) || wastage < 0 || wastage > 100) {
      setError("Wastage must be between 0 and 100%.");
      return;
    }
    try {
      const assignments = design.assignments.map((a) => ({
        regionId: a.regionId,
        materialId: a.materialId,
        colorChoice: a.colorChoice,
        colorName: a.colorName,
        finishChoice: a.finishChoice,
        customMaterialRate: a.regionId === editingRate ? materialRate : a.customMaterialRate,
        customLaborRate: a.regionId === editingRate ? laborRate : a.customLaborRate,
        customWastagePercent: a.regionId === editingRate ? wastage : a.customWastagePercent,
      }));
      await api.put(`/api/designs/${design.id}/assignments`, { assignments });
      setEditingRate(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save the rate. Please try again.");
    }
  };

  if (calculating && !estimate) {
    return (
      <div className="mt-10 flex items-center justify-center gap-2.5 text-muted-foreground" role="status">
        <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> Calculating quantities and costs…
      </div>
    );
  }

  if (error && !estimate) {
    return (
      <div className="mt-8 rounded-xl border border-destructive/40 bg-destructive/5 p-6 text-center" role="alert">
        <p className="text-sm text-destructive">{error}</p>
        <Button variant="outline" className="mt-4" onClick={() => load()}>Try again</Button>
      </div>
    );
  }

  if (!estimate) return null;

  const diff = prevTotal != null ? estimate.grandTotal - prevTotal : null;

  return (
    <div className="mt-6">
      {error ? (
        <div className="mb-4 rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive flex justify-between items-center" role="alert">
          <span>{error}</span>
          <button onClick={() => setError(null)} aria-label="Dismiss error"><X className="h-4 w-4" aria-hidden /></button>
        </div>
      ) : null}

      {/* KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Kpi label="Estimated total" value={formatINR(estimate.grandTotal)} highlight sub={diff != null && diff !== 0 ? (
          <span className={diff > 0 ? "text-amber-700" : "text-primary"}>
            {diff > 0 ? <TrendingUp className="h-3 w-3 inline mr-0.5" aria-hidden /> : <TrendingDown className="h-3 w-3 inline mr-0.5" aria-hidden />}
            {diff > 0 ? "+" : ""}{formatINR(diff)} vs before
          </span>
        ) : "materials + labor"} />
        <Kpi label="Material cost" value={formatINR(estimate.totalMaterialCost)} icon={<Layers className="h-3.5 w-3.5" aria-hidden />} />
        <Kpi label="Labor cost" value={formatINR(estimate.totalLaborCost)} icon={<IndianRupee className="h-3.5 w-3.5" aria-hidden />} />
        <Kpi label="Total renovated area" value={formatArea(estimate.totalArea)} icon={<Ruler className="h-3.5 w-3.5" aria-hidden />} />
      </div>

      {/* range */}
      <div className="mt-4 rounded-xl border border-border bg-card px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm">
          <span className="text-muted-foreground">Planning range:</span>{" "}
          <strong className="tabular-nums">{formatINR(estimate.lowEstimate)}</strong>
          <span className="text-muted-foreground"> — </span>
          <strong className="tabular-nums">{formatINR(estimate.highEstimate)}</strong>
        </div>
        <p className="text-xs text-muted-foreground">Assumes ±10–15% market variation · verify with local quotations</p>
      </div>

      {/* category cards */}
      <div className="mt-6">
        <h3 className="text-sm font-semibold mb-3">By category</h3>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {categoryTotals.map(([cat, v]) => (
            <div key={cat} className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold">{CATEGORY_LABELS[cat] ?? cat}</h4>
                <Badge variant="secondary" className="font-normal text-[10px]">{v.count} item{v.count > 1 ? "s" : ""}</Badge>
              </div>
              <dl className="mt-3 space-y-1 text-xs">
                <div className="flex justify-between"><dt className="text-muted-foreground">Material</dt><dd className="tabular-nums font-medium">{formatINR(v.materialCost)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">Labor</dt><dd className="tabular-nums font-medium">{formatINR(v.laborCost)}</dd></div>
                <div className="flex justify-between border-t border-border/70 pt-1 mt-1.5">
                  <dt className="font-semibold">Subtotal</dt>
                  <dd className="tabular-nums font-bold">{formatINR(v.subtotal)}</dd>
                </div>
              </dl>
            </div>
          ))}
        </div>
      </div>

      {/* line items with editable rates */}
      <div className="mt-6 rounded-xl border border-border bg-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
          <h3 className="text-sm font-semibold">Line items — quantities, wastage &amp; editable rates</h3>
          <Button variant="ghost" size="sm" onClick={() => load()} disabled={calculating}>
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${calculating ? "animate-spin" : ""}`} aria-hidden /> Recalculate
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[860px]">
            <thead>
              <tr className="border-b border-border bg-secondary/40 text-left text-xs text-muted-foreground">
                <th className="px-4 py-2.5 font-medium">Region / Material</th>
                <th className="px-4 py-2.5 font-medium text-right">Area</th>
                <th className="px-4 py-2.5 font-medium text-right">Base qty</th>
                <th className="px-4 py-2.5 font-medium text-right">Wastage</th>
                <th className="px-4 py-2.5 font-medium text-right">Final qty</th>
                <th className="px-4 py-2.5 font-medium text-right">Material ₹</th>
                <th className="px-4 py-2.5 font-medium text-right">Labor ₹</th>
                <th className="px-4 py-2.5 font-medium text-right">Subtotal</th>
                <th className="px-2 py-2.5" aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {estimate.items.map((it) => {
                const editing = editingRate === it.regionId;
                return (
                  <tr key={it.id} className={`border-b border-border/60 last:border-0 ${editing ? "bg-primary/5" : ""}`}>
                    <td className="px-4 py-3">
                      <p className="font-medium">{it.regionLabel}</p>
                      <p className="text-xs text-muted-foreground">{it.materialName}</p>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                      {it.isLinear ? `${it.finalQuantity} r.ft` : formatArea(it.surfaceArea)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{it.baseQuantity.toLocaleString("en-IN")}</td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {editing ? (
                        <Input
                          className="h-7 w-16 text-right ml-auto"
                          type="number" min="0" max="100" step="0.5"
                          value={rateDraft.wastage}
                          onChange={(e) => setRateDraft((d) => ({ ...d, wastage: e.target.value }))}
                          aria-label="Wastage percent"
                        />
                      ) : (
                        <span title={`+${it.wastageQuantity.toLocaleString("en-IN")} ${it.unit}`}>
                          {it.wastagePercent}%
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-medium">
                      {it.finalQuantity.toLocaleString("en-IN")} <span className="text-muted-foreground font-normal">{it.unit}</span>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {editing ? (
                        <Input
                          className="h-7 w-24 text-right ml-auto"
                          type="number" min="0" step="1"
                          value={rateDraft.materialRate}
                          onChange={(e) => setRateDraft((d) => ({ ...d, materialRate: e.target.value }))}
                          aria-label="Material rate"
                        />
                      ) : (
                        <>
                          {formatINR(it.materialCost)}
                          <p className="text-[10px] text-muted-foreground">@ ₹{it.materialRate}/{it.unit}</p>
                        </>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {editing ? (
                        <Input
                          className="h-7 w-24 text-right ml-auto"
                          type="number" min="0" step="1"
                          value={rateDraft.laborRate}
                          onChange={(e) => setRateDraft((d) => ({ ...d, laborRate: e.target.value }))}
                          aria-label="Labor rate"
                        />
                      ) : (
                        <>
                          {formatINR(it.laborCost)}
                          <p className="text-[10px] text-muted-foreground">@ ₹{it.laborRate}</p>
                        </>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-semibold">{formatINR(it.subtotal)}</td>
                    <td className="px-2 py-3">
                      {editing ? (
                        <div className="flex gap-1">
                          <Button size="icon" className="h-7 w-7" onClick={saveRate} aria-label="Save rates"><Check className="h-3.5 w-3.5" aria-hidden /></Button>
                          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setEditingRate(null)} aria-label="Cancel"><X className="h-3.5 w-3.5" aria-hidden /></Button>
                        </div>
                      ) : (
                        <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => startEdit(it.regionId)} aria-label={`Edit rates for ${it.regionLabel}`}>
                          <Pencil className="h-3.5 w-3.5" aria-hidden />
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-secondary/50 font-semibold">
                <td className="px-4 py-3" colSpan={5}>TOTAL</td>
                <td className="px-4 py-3 text-right tabular-nums">{formatINR(estimate.totalMaterialCost)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{formatINR(estimate.totalLaborCost)}</td>
                <td className="px-4 py-3 text-right tabular-nums text-primary">{formatINR(estimate.grandTotal)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* assumptions */}
      <details className="mt-5 rounded-xl border border-border bg-card px-5 py-4">
        <summary className="cursor-pointer text-sm font-semibold flex items-center gap-1.5">
          <Info className="h-4 w-4 text-primary" aria-hidden /> Assumptions &amp; measurement notes
        </summary>
        <ul className="mt-3 space-y-1.5 text-xs text-muted-foreground list-disc pl-5">
          {(measurements?.assumptions ?? []).map((a) => <li key={a}>{a}</li>)}
          {estimate.assumptions.map((a) => <li key={a}>{a}</li>)}
        </ul>
      </details>

      <div className="mt-6 flex flex-wrap justify-end gap-2.5">
        <Button variant="outline" onClick={() => onStep("report")}>
          <FileText className="h-4 w-4 mr-1.5" aria-hidden /> Go to report
        </Button>
      </div>
    </div>
  );
}

function Kpi({ label, value, highlight, sub, icon }: { label: string; value: string; highlight?: boolean; sub?: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className={`rounded-xl border p-4 ${highlight ? "border-primary/40 bg-primary/[0.05]" : "border-border bg-card"}`}>
      <p className="text-xs text-muted-foreground flex items-center gap-1.5">{icon}{label}</p>
      <p className={`mt-1.5 tabular-nums ${highlight ? "text-2xl font-bold text-primary" : "text-lg font-semibold"}`}>{value}</p>
      {sub ? <p className="mt-1 text-[11px] text-muted-foreground">{sub}</p> : null}
    </div>
  );
}

// ================= design comparison =================

function CompareDesigns({ project, refetch }: { project: ProjectDetailDTO; refetch: () => void }) {
  const designs = project.designs;
  const [busy, setBusy] = useState<string | null>(null);

  const ensureEstimate = async (designId: string) => {
    setBusy(designId);
    try {
      await api.post(`/api/designs/${designId}/calculate`);
      await refetch();
    } finally {
      setBusy(null);
    }
  };

  const rows = useMemo(() => {
    const materials = new Map<string, { design: typeof designs[0]; count: number }>();
    return designs;
  }, [designs]);

  if (designs.length < 2) {
    return (
      <div className="mt-10 max-w-lg mx-auto rounded-xl border border-dashed border-border bg-card/50 p-10 text-center">
        <Columns2 className="mx-auto h-8 w-8 text-muted-foreground/50" aria-hidden />
        <h3 className="mt-4 font-display text-lg font-semibold">Create another design to compare</h3>
        <p className="mt-2 text-sm text-muted-foreground">
          Duplicate your current design in the studio, change materials, generate, and compare totals here.
        </p>
      </div>
    );
  }

  const withEstimate = designs.filter((d) => d.estimate);
  const cheapest = withEstimate.reduce((min, d) => (d.estimate!.grandTotal < min.estimate!.grandTotal ? d : min), withEstimate[0]);

  return (
    <div className="mt-6">
      {/* cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {designs.map((d) => {
          const est = d.estimate;
          const isCheapest = d === cheapest;
          return (
            <div key={d.id} className={`rounded-xl border bg-card overflow-hidden ${d.isPreferred ? "border-primary/50 ring-1 ring-primary/30" : "border-border"}`}>
              {d.generatedImage ? (
                <img src={d.generatedImage.url} alt={`${d.name} visualization`} className="w-full aspect-[16/10] object-cover" />
              ) : (
                <div className="w-full aspect-[16/10] bg-muted flex flex-col items-center justify-center gap-2 text-muted-foreground text-xs">
                  {busy === d.id ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : "Not generated yet"}
                </div>
              )}
              <div className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold truncate">{d.name}</h4>
                  <div className="flex gap-1 shrink-0">
                    {d.isPreferred ? <Badge className="font-normal text-[10px]"><Star className="h-3 w-3 mr-1 fill-current" aria-hidden />Preferred</Badge> : null}
                    {isCheapest && est ? <Badge variant="outline" className="font-normal text-[10px] text-primary border-primary/40">Lowest cost</Badge> : null}
                  </div>
                </div>
                <dl className="mt-3 space-y-1 text-xs">
                  <Row label="Materials" value={`${d.assignments.length} region${d.assignments.length > 1 ? "s" : ""} assigned`} />
                  <Row label="Renovated area" value={est ? formatArea(est.totalArea) : "—"} />
                  <Row label="Material cost" value={est ? formatINR(est.totalMaterialCost) : "—"} />
                  <Row label="Labor cost" value={est ? formatINR(est.totalLaborCost) : "—"} />
                </dl>
                <p className="mt-3 pt-3 border-t border-border/70 flex items-baseline justify-between">
                  <span className="text-xs text-muted-foreground">Total</span>
                  <span className="font-display text-xl font-bold tabular-nums">{est ? formatINR(est.grandTotal) : "—"}</span>
                </p>
                {est ? (
                  <p className="text-[10px] text-muted-foreground text-right">range {formatINRShort(est.lowEstimate)}–{formatINRShort(est.highEstimate)}</p>
                ) : null}
                <div className="mt-3 flex gap-2">
                  {est ? (
                    <Button
                      size="sm"
                      variant={d.isPreferred ? "secondary" : "outline"}
                      className="flex-1"
                      onClick={async () => {
                        await api.post(`/api/designs/${d.id}/preferred`);
                        await refetch();
                      }}
                    >
                      <Star className={`h-3.5 w-3.5 mr-1.5 ${d.isPreferred ? "fill-current" : ""}`} aria-hidden />
                      {d.isPreferred ? "Preferred" : "Set preferred"}
                    </Button>
                  ) : (
                    <Button size="sm" variant="outline" className="flex-1" disabled={busy === d.id} onClick={() => ensureEstimate(d.id)}>
                      {busy === d.id ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" aria-hidden /> : <Calculator className="h-3.5 w-3.5 mr-1.5" aria-hidden />}
                      Calculate
                    </Button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* material diff table */}
      <div className="mt-6 rounded-xl border border-border bg-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border">
          <h3 className="text-sm font-semibold">Material choices side by side</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[640px]">
            <thead>
              <tr className="border-b border-border bg-secondary/40 text-left text-xs text-muted-foreground">
                <th className="px-5 py-2.5 font-medium">Region</th>
                {designs.map((d) => (
                  <th key={d.id} className="px-5 py-2.5 font-medium">{d.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {project.regions.map((r) => (
                <tr key={r.id} className="border-b border-border/60 last:border-0">
                  <td className="px-5 py-2.5 font-medium">{r.label}</td>
                  {designs.map((d) => {
                    const a = d.assignments.find((x) => x.regionId === r.id);
                    return (
                      <td key={d.id} className="px-5 py-2.5">
                        {a ? (
                          <span className="inline-flex items-center gap-1.5">
                            <span className="h-3 w-3 rounded-full border border-border shrink-0" style={{ background: a.colorChoice ?? "#D6D3D1" }} aria-hidden />
                            <span className="truncate">{a.material.name}</span>
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {rows ? null : null}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums">{value}</dd>
    </div>
  );
}

// ================= report panel =================

function ReportPanel({ project, designId, refetch }: { project: ProjectDetailDTO; designId: string; refetch: () => void }) {
  const design = project.designs.find((d) => d.id === designId)!;
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const generateReport = async () => {
    setGenerating(true);
    setError(null);
    try {
      const res = await api.post<{ report: { id: string; fileName: string; sizeBytes: number; downloadUrl: string } }>(`/api/designs/${designId}/report`);
      setDownloadUrl(res.report.downloadUrl);
      await refetch();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't generate the report. Please try again.");
    } finally {
      setGenerating(false);
    }
  };

  /** Download PDF: show progress, save locally to disk, and open in a new tab. */
  const downloadReport = async (url: string, fileName?: string) => {
    setDownloading(true);
    setError(null);

    // Pre-open preview tab synchronously on click to avoid popup blocker
    let previewTab: Window | null = null;
    try {
      previewTab = window.open("", "_blank");
      if (previewTab) {
        previewTab.document.write(
          `<!DOCTYPE html><html><head><title>Opening Report...</title><style>body{margin:0;font-family:system-ui,-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;background:#090d16;color:#94a3b8;}</style></head><body><div style="text-align:center;"><p style="font-size:16px;color:#f8fafc;margin-bottom:6px;font-weight:600;">Preparing your renovation report...</p><p style="font-size:13px;">The PDF will open shortly and download to your device.</p></div></body></html>`
        );
      }
    } catch {
      // ignore popup blocker if restricted
    }

    try {
      const res = await fetch(url, { credentials: "same-origin" });
      if (!res.ok) {
        let message = `Download failed (HTTP ${res.status})`;
        try {
          const json = await res.json();
          if (json?.error?.message) message = json.error.message;
        } catch {
          // ignore non-json
        }
        throw new Error(message);
      }

      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);

      // 1. Display PDF in the new tab
      if (previewTab && !previewTab.closed) {
        previewTab.location.href = blobUrl;
      } else {
        window.open(blobUrl, "_blank");
      }

      // 2. Automatically trigger direct local disk download
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = fileName || "renovation-report.pdf";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      // Revoke blob URL after 1 minute
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    } catch (err) {
      if (previewTab && !previewTab.closed) {
        previewTab.close();
      }
      setError(err instanceof Error ? err.message : "Download failed. Please try again.");
    } finally {
      setDownloading(false);
    }
  };

  const existingReport = design.reportId;

  return (
    <div className="mt-6 max-w-2xl">
      <div className="rounded-xl border border-border bg-card p-6">
        <div className="flex items-start gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <FileText className="h-6 w-6" aria-hidden />
          </span>
          <div className="flex-1">
            <h3 className="font-display text-lg font-semibold">Renovation plan report (PDF)</h3>
            <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">
              A contractor-ready document with your original and redesigned photos, the material specification,
              estimated measurements with confidence levels, quantities with wastage, transparent costs and all
              assumptions and limitations.
            </p>
            <ul className="mt-3 grid sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
              {["Project overview with before/after photos", "Design specification (region → material)", "Measurements & confidence", "Quantities + wastage", "Material & labor costs", "Assumptions, limitations & disclaimer"].map((f) => (
                <li key={f} className="flex items-center gap-1.5"><Check className="h-3 w-3 text-primary shrink-0" aria-hidden />{f}</li>
              ))}
            </ul>

            {error ? (
              <div className="mt-4 rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive" role="alert">{error}</div>
            ) : null}

            <div className="mt-5 flex flex-wrap gap-2.5">
              <Button onClick={generateReport} disabled={generating || downloading}>
                {generating ? <Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden /> : <FileText className="h-4 w-4 mr-2" aria-hidden />}
                {existingReport ? "Regenerate report" : "Generate report"}
              </Button>
              {existingReport && !generating ? (
                <Button
                  variant="outline"
                  disabled={downloading}
                  onClick={() => downloadReport(`/api/reports/${existingReport}`, `renovation-report-${designId}.pdf`)}
                >
                  {downloading ? (
                    <><Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden /> Preparing download…</>
                  ) : (
                    <><Download className="h-4 w-4 mr-2" aria-hidden /> Download latest PDF</>
                  )}
                </Button>
              ) : null}
              {downloadUrl && !generating ? (
                <Button
                  variant="secondary"
                  disabled={downloading}
                  onClick={() => downloadReport(downloadUrl, `renovation-report-new-${designId}.pdf`)}
                >
                  {downloading ? (
                    <><Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden /> Preparing download…</>
                  ) : (
                    <><Download className="h-4 w-4 mr-2" aria-hidden /> Download new report</>
                  )}
                </Button>
              ) : null}
            </div>

            {design.estimate ? (
              <p className="mt-4 text-xs text-muted-foreground">
                This report uses <strong>{design.name}</strong> with a total estimate of{" "}
                <strong>{formatINR(design.estimate.grandTotal)}</strong> (range {formatINRShort(design.estimate.lowEstimate)}–{formatINRShort(design.estimate.highEstimate)}).
              </p>
            ) : (
              <p className="mt-4 text-xs text-amber-700">Calculate the estimate for this design first — the report needs quantities and costs.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
