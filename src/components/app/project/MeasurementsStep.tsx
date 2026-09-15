"use client";

// Step 6 — Surface area estimation with reference measurement input,
// confidence levels, wall gross/openings/net breakdown, and assumptions.

import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/client/api";
import type { MeasurementsDTO, ProjectDetailDTO } from "@/lib/client/types";
import { formatArea, CONFIDENCE_LABELS } from "@/lib/client/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Ruler, Loader2, ArrowRight, Info, Check, RefreshCw } from "lucide-react";

export function MeasurementsStep({
  project,
  onStep,
  refetch,
}: {
  project: ProjectDetailDTO;
  onStep: (step: string) => void;
  refetch: () => void;
}) {
  const design = project.designs.find((d) => d.isPreferred) ?? project.designs[0] ?? null;
  const [data, setData] = useState<MeasurementsDTO | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // reference form
  const [refRegionId, setRefRegionId] = useState<string>("");
  const [refWidth, setRefWidth] = useState<string>("");
  const [refHeight, setRefHeight] = useState<string>("");
  const [savingRef, setSavingRef] = useState(false);

  const load = async () => {
    if (!design) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<{ measurements: MeasurementsDTO }>(`/api/designs/${design.id}/measurements`);
      setData(res.measurements);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't load measurements.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // prefill from saved profile
    if (project.measurementProfile) {
      setRefRegionId(project.measurementProfile.refRegionId ?? "");
      setRefWidth(project.measurementProfile.refWidthFt?.toString() ?? "");
      setRefHeight(project.measurementProfile.refHeightFt?.toString() ?? "");
    } else {
      const door = project.regions.find((r) => r.type === "DOOR");
      if (door) setRefRegionId(door.id);
    }
  }, [design?.id]);

  const saveReference = async () => {
    if (!design) return;
    setSavingRef(true);
    setError(null);
    try {
      const res = await api.put<{ measurements: MeasurementsDTO }>(`/api/designs/${design.id}/measurements`, {
        referenceType: "OTHER",
        refRegionId: refRegionId || null,
        refWidthFt: refWidth ? Number(refWidth) : null,
        refHeightFt: refHeight ? Number(refHeight) : null,
      });
      setData(res.measurements);
      await refetch();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save the reference measurement.");
    } finally {
      setSavingRef(false);
    }
  };

  if (!design) {
    return (
      <div className="max-w-md mx-auto mt-16 rounded-xl border border-dashed border-border bg-card/50 p-10 text-center">
        <h2 className="font-display text-xl font-semibold">No designs yet</h2>
        <p className="mt-2 text-sm text-muted-foreground">Create a design concept first.</p>
        <Button className="mt-5" onClick={() => onStep("design")}>Go to design studio</Button>
      </div>
    );
  }

  const confBadge = (c: string) => (
    <Badge
      variant="outline"
      className={`font-normal text-[10px] ${
        c === "HIGH" ? "border-primary/40 text-primary" : c === "MODERATE" ? "border-amber-500/50 text-amber-700" : "border-muted text-muted-foreground"
      }`}
    >
      {CONFIDENCE_LABELS[c] ?? c} confidence
    </Badge>
  );

  return (
    <div className="max-w-5xl mx-auto">
      <div className="text-center">
        <h2 className="font-display text-2xl sm:text-3xl font-semibold">Surface measurements <span className="text-muted-foreground font-normal text-lg">(estimated)</span></h2>
        <p className="mt-2 text-muted-foreground max-w-2xl mx-auto">
          Areas are estimated from your photo using a scale reference. Improve accuracy by entering a known
          dimension — your main door is a great reference.
        </p>
      </div>

      {/* reference input */}
      <div className="mt-8 rounded-xl border border-primary/30 bg-primary/[0.04] p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
            <Ruler className="h-4.5 w-4.5" aria-hidden />
          </span>
          <div className="flex-1">
            <h3 className="text-sm font-semibold">Reference measurement (optional, improves accuracy)</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Pick a region and enter its real-world size. We rescale every measurement from it.
            </p>
            <div className="mt-3.5 grid sm:grid-cols-[1fr_110px_110px_auto] gap-3 items-end">
              <div className="space-y-1.5">
                <Label htmlFor="ref-region" className="text-xs">Reference region</Label>
                <Select value={refRegionId} onValueChange={setRefRegionId}>
                  <SelectTrigger id="ref-region" aria-label="Reference region"><SelectValue placeholder="Choose a region…" /></SelectTrigger>
                  <SelectContent>
                    {project.regions.filter((r) => r.accepted).map((r) => (
                      <SelectItem key={r.id} value={r.id}>{r.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ref-width" className="text-xs">Width (ft)</Label>
                <Input id="ref-width" type="number" min="0.5" max="500" step="0.5" placeholder="3.5" value={refWidth} onChange={(e) => setRefWidth(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ref-height" className="text-xs">Height (ft)</Label>
                <Input id="ref-height" type="number" min="0.5" max="500" step="0.5" placeholder="7" value={refHeight} onChange={(e) => setRefHeight(e.target.value)} />
              </div>
              <Button onClick={saveReference} disabled={!refRegionId || !refWidth || savingRef} variant="secondary">
                {savingRef ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Check className="h-4 w-4" aria-hidden />}
                <span className="ml-1.5">Apply</span>
              </Button>
            </div>
          </div>
        </div>
      </div>

      {error ? (
        <div className="mt-4 rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive" role="alert">{error}</div>
      ) : null}

      {loading && !data ? (
        <div className="mt-8 flex items-center justify-center gap-2.5 text-muted-foreground" role="status">
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> Measuring surfaces…
        </div>
      ) : data ? (
        <>
          {/* scale summary */}
          <div className="mt-6 grid sm:grid-cols-3 gap-4">
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs text-muted-foreground">Scale reference</p>
              <p className="mt-1 text-sm font-medium">
                {data.referenceUsed
                  ? `${data.referenceUsed.label}${data.referenceUsed.widthFt ? ` — ${data.referenceUsed.widthFt} ft${data.referenceUsed.heightFt ? ` × ${data.referenceUsed.heightFt} ft` : ""}` : ""}`
                  : "—"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {data.referenceUsed?.auto ? "Assumed standard size — enter your own for better accuracy" : "Your measurement"}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs text-muted-foreground">Net paintable wall area</p>
              <p className="mt-1 text-lg font-semibold tabular-nums">{formatArea(data.wall.net)}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {formatArea(data.wall.gross)} gross − {formatArea(data.wall.openings)} openings
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs text-muted-foreground">Overall confidence</p>
              <div className="mt-1.5">{confBadge(data.confidence)}</div>
              <p className="mt-1 text-xs text-muted-foreground">Improves with a reference measurement</p>
            </div>
          </div>

          {/* region table */}
          <div className="mt-6 rounded-xl border border-border bg-card overflow-hidden">
            <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
              <h3 className="text-sm font-semibold">Per-region estimates</h3>
              <Button variant="ghost" size="sm" onClick={load} aria-label="Recalculate measurements">
                <RefreshCw className="h-3.5 w-3.5 mr-1.5" aria-hidden /> Refresh
              </Button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-secondary/40 text-left text-xs text-muted-foreground">
                    <th className="px-5 py-2.5 font-medium">Region</th>
                    <th className="px-5 py-2.5 font-medium">Type</th>
                    <th className="px-5 py-2.5 font-medium text-right">Area</th>
                    <th className="px-5 py-2.5 font-medium text-right">Railing run</th>
                    <th className="px-5 py-2.5 font-medium text-right">Confidence</th>
                  </tr>
                </thead>
                <tbody>
                  {data.regions.map((r) => (
                    <tr key={r.regionId} className="border-b border-border/60 last:border-0">
                      <td className="px-5 py-2.5 font-medium">{r.label}</td>
                      <td className="px-5 py-2.5 text-muted-foreground">{r.type.toLowerCase()}</td>
                      <td className="px-5 py-2.5 text-right tabular-nums">{r.areaSqft ? formatArea(r.areaSqft) : "—"}</td>
                      <td className="px-5 py-2.5 text-right tabular-nums">{r.lengthFt ? `${r.lengthFt} ft` : "—"}</td>
                      <td className="px-5 py-2.5 text-right">{confBadge(r.confidence)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* assumptions */}
          <details className="mt-5 rounded-xl border border-border bg-card px-5 py-4">
            <summary className="cursor-pointer text-sm font-semibold flex items-center gap-1.5">
              <Info className="h-4 w-4 text-primary" aria-hidden /> How these numbers were estimated
            </summary>
            <ul className="mt-3 space-y-1.5 text-xs text-muted-foreground list-disc pl-5">
              {data.assumptions.map((a) => <li key={a}>{a}</li>)}
            </ul>
          </details>

          <div className="mt-6 flex justify-end gap-2.5">
            <Button onClick={() => onStep("estimate")}>
              Continue to estimate <ArrowRight className="h-4 w-4 ml-1.5" aria-hidden />
            </Button>
          </div>
        </>
      ) : null}
    </div>
  );
}
