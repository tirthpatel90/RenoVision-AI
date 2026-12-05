"use client";

// ArchitecturalRoiCalculator — real-time elevation budget & equity estimator.
// Uses AnimeCounter for smooth tabular-nums value transitions across sliders and finish tiers.

import { useMemo, useState } from "react";
import { Home, CheckCircle2 } from "lucide-react";
import { formatINR } from "@/lib/money";
import { AnimeCounter } from "@/components/AnimeCounter";

interface ElevationTier {
  id: string;
  name: string;
  tagline: string;
  ratePerSqFt: number;
  curbAppreciation: string;
  recommendedFor: string;
}

const ELEVATION_TIERS: ElevationTier[] = [
  {
    id: "refined",
    name: "Refined Emulsion & Accent",
    tagline: "Weatherproof silicone emulsion, stone trim & protective coping",
    ratePerSqFt: 75,
    curbAppreciation: "+8% to 12%",
    recommendedFor: "Bungalows and villas looking for a durable exterior refresh",
  },
  {
    id: "contemporary",
    name: "Quartzite & Textured Stone",
    tagline: "Split-face natural stone cladding, grooved stucco & glass balcony",
    ratePerSqFt: 165,
    curbAppreciation: "+14% to 18%",
    recommendedFor: "Modern family homes and independent urban residences",
  },
  {
    id: "bespoke",
    name: "Dry-Clad Porcelain & Louvers",
    tagline: "Large-format ventilated porcelain slabs, timber louvers & lighting",
    ratePerSqFt: 310,
    curbAppreciation: "+20% to 28%",
    recommendedFor: "Bespoke estates and contemporary architectural elevations",
  },
];

export function ArchitecturalRoiCalculator() {
  const [facadeArea, setFacadeArea] = useState<number>(2200);
  const [selectedTierId, setSelectedTierId] = useState<string>("contemporary");
  const [includeGlassUpgrade, setIncludeGlassUpgrade] = useState<boolean>(true);

  const selectedTier = useMemo(
    () => ELEVATION_TIERS.find((t) => t.id === selectedTierId) ?? ELEVATION_TIERS[1],
    [selectedTierId]
  );

  const stats = useMemo(() => {
    const baseBudget = facadeArea * selectedTier.ratePerSqFt;
    const glassCost = includeGlassUpgrade ? 38500 : 0;
    const totalCost = baseBudget + glassCost;

    const materialPortion = Math.round(totalCost * 0.64);
    const laborPortion = Math.round(totalCost * 0.36);
    const estimatedValueBoost = Math.round(totalCost * 2.3);

    return {
      totalCost,
      materialPortion,
      laborPortion,
      estimatedValueBoost,
      paintLiters: Math.round((facadeArea * 2.2) / 80),
      claddingSqFt: selectedTier.id === "refined" ? 0 : Math.round(facadeArea * 0.32),
    };
  }, [facadeArea, selectedTier, includeGlassUpgrade]);

  return (
    <div className="rounded-2xl border border-stone-800 bg-[#111214] text-white shadow-2xl p-6 sm:p-10 relative overflow-hidden">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between pb-8 border-b border-stone-800 gap-6">
        <div>
          <h3 className="font-display text-2xl sm:text-3xl lg:text-4xl font-semibold tracking-tight text-white">
            Simulate elevation area, materials &amp; budget range
          </h3>
          <p className="text-stone-400 text-sm mt-2 max-w-xl leading-relaxed">
            Adjust surface area and finish specification to preview material vs labor splits and indicative curb-value impact before requesting contractor quotes.
          </p>
        </div>

        {/* Live Animated Metric Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 shrink-0">
          <div className="rounded-xl border border-stone-800 bg-stone-950/90 px-5 py-4">
            <span className="text-xs text-stone-400 block">Indicative total budget</span>
            <span className="text-2xl sm:text-3xl font-display font-semibold text-emerald-400 mt-1 block">
              <AnimeCounter value={stats.totalCost} duration={500} formatter={formatINR} />
            </span>
            <span className="text-[11px] text-stone-400 mt-1 block">Materials + labor</span>
          </div>

          <div className="rounded-xl border border-[#e08b52]/35 bg-[#e08b52]/10 px-5 py-4">
            <span className="text-xs text-[#f0ba92] block">Indicative property value lift</span>
            <span className="text-2xl sm:text-3xl font-display font-semibold text-[#f3c7a5] mt-1 block">
              +<AnimeCounter value={stats.estimatedValueBoost} duration={550} formatter={formatINR} />
            </span>
            <span className="text-[11px] text-stone-300 mt-1 block">
              Typical appreciation: {selectedTier.curbAppreciation}
            </span>
          </div>
        </div>
      </div>

      {/* Main Interactive Controls */}
      <div className="grid lg:grid-cols-12 gap-8 pt-8">
        <div className="lg:col-span-7 space-y-6">
          {/* Surface Area Slider */}
          <div className="rounded-xl border border-stone-800 bg-stone-900/50 p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-stone-200 flex items-center gap-2">
                <Home className="h-4 w-4 text-[#c98a58]" aria-hidden />
                Exterior elevation area
              </span>
              <span className="text-lg font-mono font-semibold text-white tabular-nums">
                {facadeArea.toLocaleString("en-IN")}{" "}
                <span className="text-xs font-normal text-stone-400">sq ft</span>
              </span>
            </div>

            <input
              type="range"
              min={800}
              max={6500}
              step={100}
              value={facadeArea}
              onChange={(e) => setFacadeArea(Number(e.target.value))}
              className="w-full mt-4 h-2 bg-stone-800 rounded-lg appearance-none cursor-pointer accent-[#c98a58]"
              aria-label="Adjust facade area"
            />

            <div className="flex justify-between text-[11px] text-stone-400 mt-2">
              <span>800 sq ft (Compact)</span>
              <span>2,500 sq ft (Independent home)</span>
              <span>6,500 sq ft (Estate)</span>
            </div>
          </div>

          {/* Tier Selection */}
          <div>
            <span className="text-xs font-medium text-stone-300 block mb-3">
              Architectural finish tier
            </span>
            <div className="grid sm:grid-cols-3 gap-3">
              {ELEVATION_TIERS.map((tier) => {
                const isSelected = tier.id === selectedTierId;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() => setSelectedTierId(tier.id)}
                    className={`p-4 rounded-xl text-left border transition-colors duration-200 flex flex-col justify-between ${
                      isSelected
                        ? "border-[#c98a58] bg-[#c98a58]/10 text-white"
                        : "border-stone-800 bg-stone-900/40 text-stone-400 hover:border-stone-700 hover:text-stone-200"
                    }`}
                  >
                    <div>
                      <span className="text-xs font-mono font-semibold text-[#c98a58] tabular-nums">
                        ₹{tier.ratePerSqFt} / sq ft
                      </span>
                      <h4 className="text-sm font-semibold text-white mt-1.5">{tier.name}</h4>
                      <p className="text-[11px] text-stone-400 mt-1 leading-snug line-clamp-2">
                        {tier.tagline}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Balcony Upgrade Toggle */}
          <div className="flex items-center justify-between gap-4 p-4 rounded-xl border border-stone-800 bg-stone-900/50">
            <div>
              <p className="text-sm font-medium text-stone-100">
                Cantilever balcony toughened glass railing
              </p>
              <p className="text-xs text-stone-400 mt-0.5">
                12mm laminated glass with SS304 handrail &amp; channel
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={includeGlassUpgrade}
              onClick={() => setIncludeGlassUpgrade(!includeGlassUpgrade)}
              className={`h-6 w-11 rounded-full transition-colors relative flex items-center p-0.5 shrink-0 ${
                includeGlassUpgrade ? "bg-[#c98a58]" : "bg-stone-800"
              }`}
              aria-label="Toggle structural glass upgrade"
            >
              <span
                className={`h-5 w-5 rounded-full bg-white shadow transform transition-transform ${
                  includeGlassUpgrade ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>
        </div>

        {/* Right Column: Live Cost Breakdown */}
        <div className="lg:col-span-5 rounded-xl border border-stone-800 bg-stone-950/85 p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-stone-800 text-xs">
              <span className="font-medium text-stone-200">Cost formula breakdown</span>
              <span className="text-emerald-400">Live INR rates</span>
            </div>

            <div className="mt-4 space-y-3.5 text-xs">
              <div className="flex items-center justify-between pb-2.5 border-b border-stone-900">
                <span className="text-stone-400">Materials purchase (~64%)</span>
                <span className="text-stone-100 font-mono font-semibold">
                  <AnimeCounter value={stats.materialPortion} duration={480} formatter={formatINR} />
                </span>
              </div>
              <div className="flex items-center justify-between pb-2.5 border-b border-stone-900">
                <span className="text-stone-400">Civil labor &amp; scaffolding (~36%)</span>
                <span className="text-stone-100 font-mono font-semibold">
                  <AnimeCounter value={stats.laborPortion} duration={480} formatter={formatINR} />
                </span>
              </div>
              <div className="flex items-center justify-between pb-2.5 border-b border-stone-900">
                <span className="text-stone-400">Weatherproof paint requirement</span>
                <span className="text-[#e0b088] font-mono font-medium">
                  ~<AnimeCounter value={stats.paintLiters} duration={420} /> Litres
                </span>
              </div>
              {stats.claddingSqFt > 0 && (
                <div className="flex items-center justify-between pb-2.5 border-b border-stone-900">
                  <span className="text-stone-400">Accent stone / porcelain zone</span>
                  <span className="text-[#e0b088] font-mono font-medium">
                    ~<AnimeCounter value={stats.claddingSqFt} duration={420} /> sq ft
                  </span>
                </div>
              )}
            </div>

            <div className="mt-6 p-3.5 rounded-lg bg-stone-900/70 border border-stone-800 text-xs text-stone-300 leading-relaxed">
              <div className="flex items-center gap-1.5 font-semibold text-white mb-1">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden />
                <span>Recommended fit</span>
              </div>
              <span>{selectedTier.recommendedFor}</span>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-stone-800 text-[11px] text-stone-400 flex items-center justify-between gap-2">
            <span>Every unit rate stays editable inside your project workspace.</span>
            <span className="text-[#c98a58] font-medium shrink-0">Indicative guide</span>
          </div>
        </div>
      </div>
    </div>
  );
}
