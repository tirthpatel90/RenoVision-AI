"use client";

// Interactive Real-Time Architecture ROI & Value Estimator
// An elite, tactile calculator showing property value appreciation, energy efficiency,
// and curb appeal multiplier alongside live material and contractor cost takeoffs.

import { useState, useMemo } from "react";
import { TrendingUp, Sparkles, Building2, Home, CheckCircle2, IndianRupee } from "lucide-react";
import { formatINR } from "@/lib/money";

interface ElevationTier {
  id: string;
  name: string;
  tagline: string;
  ratePerSqFt: number; // in INR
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
    recommendedFor: "Bungalows & villas looking for high-durability refresh",
  },
  {
    id: "contemporary",
    name: "Quartzite & Textured Stone",
    tagline: "Split-face natural stone cladding, grooved stucco & glass balcony",
    ratePerSqFt: 165,
    curbAppreciation: "+14% to 18%",
    recommendedFor: "Modern luxury homes and prime urban residences",
  },
  {
    id: "bespoke",
    name: "Architectural Dry-Clad Porcelain",
    tagline: "Large-format ventilated porcelain slabs, teak louvers & concealed LEDs",
    ratePerSqFt: 310,
    curbAppreciation: "+20% to 28%",
    recommendedFor: "Ultra-luxury bespoke estates & contemporary architecture",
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

    // Estimated value upside on home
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
    <div className="rounded-3xl border border-stone-800/80 bg-gradient-to-b from-stone-950 via-stone-900 to-stone-950 text-white shadow-2xl p-6 sm:p-10 relative overflow-hidden ring-1 ring-white/10">
      {/* Ambient background lighting */}
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-primary/10 rounded-full blur-[120px] pointer-events-none" />

      {/* Header */}
      <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between pb-8 border-b border-stone-800 gap-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-xs font-mono font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20 mb-3">
            <TrendingUp className="h-3.5 w-3.5" />
            <span>Smart Renovation Economics</span>
          </div>
          <h3 className="font-display text-2xl sm:text-3xl lg:text-4xl font-semibold tracking-tight text-white">
            Plan your investment & value appreciation
          </h3>
          <p className="text-stone-400 text-sm mt-1 max-w-xl">
            Simulate exterior surface dimensions and architectural finish tiers. See real material takeoffs and estimated equity appreciation before spending a single rupee.
          </p>
        </div>

        {/* Live ROI Metric Card */}
        <div className="flex gap-4 sm:gap-6 shrink-0">
          <div className="rounded-2xl border border-stone-800 bg-stone-950/80 p-4 px-6 text-center sm:text-left">
            <span className="text-[10px] font-mono uppercase tracking-wider text-stone-500 block">
              Estimated Total Budget
            </span>
            <span className="text-2xl sm:text-3xl font-display font-semibold text-emerald-400 mt-0.5 block">
              {formatINR(stats.totalCost)}
            </span>
            <span className="text-[11px] font-mono text-stone-400 mt-1 block">
              Materials + Labor Included
            </span>
          </div>

          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 px-6 text-center sm:text-left">
            <span className="text-[10px] font-mono uppercase tracking-wider text-amber-400/80 block">
              Estimated Equity Upside
            </span>
            <span className="text-2xl sm:text-3xl font-display font-semibold text-amber-300 mt-0.5 block">
              +{formatINR(stats.estimatedValueBoost)}
            </span>
            <span className="text-[11px] font-mono text-amber-200/60 mt-1 block">
              Curb Appeal Boost: {selectedTier.curbAppreciation}
            </span>
          </div>
        </div>
      </div>

      {/* Main Interactive Controls */}
      <div className="relative z-10 grid lg:grid-cols-12 gap-8 pt-8">
        {/* Left Column: Surface Area Slider & Tier Buttons */}
        <div className="lg:col-span-7 space-y-6">
          {/* Surface Area Slider */}
          <div className="rounded-2xl border border-stone-800/80 bg-stone-900/40 p-5 backdrop-blur-sm">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-stone-200 flex items-center gap-2">
                <Home className="h-4 w-4 text-amber-400" />
                Total Exterior Elevation Surface
              </span>
              <span className="text-lg font-mono font-bold text-white">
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
              className="w-full mt-4 h-2 bg-stone-800 rounded-lg appearance-none cursor-pointer accent-amber-500"
              aria-label="Adjust facade area"
            />

            <div className="flex justify-between text-[11px] font-mono text-stone-400 mt-2">
              <span>800 sq ft (Compact Villa)</span>
              <span>2,500 sq ft (Independent Bungalow)</span>
              <span>6,500 sq ft (Palatial Estate)</span>
            </div>
          </div>

          {/* Tier Buttons */}
          <div>
            <span className="text-xs font-mono uppercase tracking-wider text-stone-400 block mb-3 font-semibold">
              Select Architectural Finish Specification
            </span>
            <div className="grid sm:grid-cols-3 gap-3">
              {ELEVATION_TIERS.map((tier) => {
                const isSelected = tier.id === selectedTierId;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() => setSelectedTierId(tier.id)}
                    className={`p-4 rounded-2xl text-left border transition-all duration-300 relative flex flex-col justify-between ${
                      isSelected
                        ? "border-amber-400/90 bg-amber-500/10 shadow-lg shadow-amber-500/5 ring-1 ring-amber-400/40"
                        : "border-stone-800/80 bg-stone-900/30 text-stone-400 hover:border-stone-700 hover:text-stone-200"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-mono font-bold text-amber-400">
                          ₹{tier.ratePerSqFt}/sq ft
                        </span>
                        {isSelected && (
                          <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
                        )}
                      </div>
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
          <div className="flex items-center justify-between p-4 rounded-2xl border border-stone-800/80 bg-stone-900/40">
            <div>
              <p className="text-sm font-medium text-stone-200">
                Cantilever Balcony Glass & Railing Upgrade
              </p>
              <p className="text-xs text-stone-400">
                12mm laminated toughened glass with concealed SS304 channel
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIncludeGlassUpgrade(!includeGlassUpgrade)}
              className={`h-6 w-11 rounded-full transition-colors relative flex items-center p-0.5 ${
                includeGlassUpgrade ? "bg-amber-500" : "bg-stone-800"
              }`}
              aria-label="Toggle structural glass upgrade"
            >
              <span
                className={`h-5 w-5 rounded-full bg-white shadow-md transform transition-transform ${
                  includeGlassUpgrade ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>
        </div>

        {/* Right Column: Live Bill of Quantities Breakdown */}
        <div className="lg:col-span-5 rounded-2xl border border-stone-800/80 bg-stone-950/70 p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-stone-800 text-xs font-mono text-stone-400">
              <span className="uppercase tracking-wider">Itemized Cost Formula</span>
              <span className="text-emerald-400">Live INR Rates</span>
            </div>

            <div className="mt-4 space-y-3.5 text-xs font-mono">
              <div className="flex items-center justify-between pb-2 border-b border-stone-900">
                <span className="text-stone-400">Material Purchase Estimate</span>
                <span className="text-stone-200 font-semibold">{formatINR(stats.materialPortion)}</span>
              </div>
              <div className="flex items-center justify-between pb-2 border-b border-stone-900">
                <span className="text-stone-400">Skilled Civil Labor & Scaffolding</span>
                <span className="text-stone-200 font-semibold">{formatINR(stats.laborPortion)}</span>
              </div>
              <div className="flex items-center justify-between pb-2 border-b border-stone-900">
                <span className="text-stone-400">Calculated Weatherproof Paint</span>
                <span className="text-amber-400 font-medium">~{stats.paintLiters} Litres</span>
              </div>
              {stats.claddingSqFt > 0 && (
                <div className="flex items-center justify-between pb-2 border-b border-stone-900">
                  <span className="text-stone-400">Accent Stone / Porcelain Slabs</span>
                  <span className="text-amber-400 font-medium">~{stats.claddingSqFt} sq ft</span>
                </div>
              )}
            </div>

            <div className="mt-6 p-3.5 rounded-xl bg-stone-900/60 border border-stone-800 text-[11px] text-stone-300 leading-relaxed">
              <div className="flex items-center gap-1.5 font-semibold text-white mb-1">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <span>Recommended Specification:</span>
              </div>
              <span>{selectedTier.recommendedFor}</span>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-stone-800 text-[11px] text-stone-400 flex items-center justify-between">
            <span>Every single unit cost is editable in your exported plan.</span>
            <span className="font-mono text-amber-400 font-semibold">Contractor Grade</span>
          </div>
        </div>
      </div>
    </div>
  );
}

