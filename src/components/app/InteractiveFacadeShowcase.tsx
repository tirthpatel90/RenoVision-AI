"use client";

// Interactive Live Facade Studio Showcase
// A truly premium, memorable showcase that lets prospective clients click real material swatches
// to see the house re-texture live, toggle an AI region boundary overlay, and see instant price takeoffs.

import { useState } from "react";
import { BeforeAfterSlider } from "./BeforeAfterSlider";
import { Sparkles, Scan, Layers, Check, Calculator, ShieldCheck } from "lucide-react";

interface StyleVariant {
  id: string;
  name: string;
  tagline: string;
  afterImage: string;
  accentColor: string;
  materials: { name: string; type: string; cost: string }[];
  totalEst: string;
}

const VARIANTS: StyleVariant[] = [
  {
    id: "warm-earth",
    name: "Earthy Terracotta & Sage",
    tagline: "Natural split-face sandstone cladding with weatherproof sage accent walls",
    afterImage: "/demo/after.png",
    accentColor: "#9E5A38",
    materials: [
      { name: "Teak Brown Stone Cladding", type: "Pillars & Base", cost: "₹48,000" },
      { name: "Olive Sage Weatherproof", type: "Main Upper Wall", cost: "₹34,500" },
      { name: "Warm Cream Primer Coat", type: "Parapet & Trim", cost: "₹18,200" },
    ],
    totalEst: "₹1,42,000",
  },
  {
    id: "nordic-minimal",
    name: "Modern Charcoal & Sand",
    tagline: "Granite texture finishes with minimalist dark grey trim & glass accents",
    afterImage: "/gallery/verify-08-design.png",
    accentColor: "#2F3538",
    materials: [
      { name: "Charcoal Slate Cladding", type: "Accent Columns", cost: "₹56,000" },
      { name: "Limestone Off-White", type: "Facade Body", cost: "₹38,000" },
      { name: "Toughened Glass Railing", type: "Balcony Upgrade", cost: "₹28,500" },
    ],
    totalEst: "₹1,68,500",
  },
  {
    id: "ai-detection",
    name: "AI Polygon Boundary Mapping",
    tagline: "Inspect how our AI neural engine detects and extracts architectural regions",
    afterImage: "/gallery/verify-06-regions.png",
    accentColor: "#2563EB",
    materials: [
      { name: "Ground Wall (W1)", type: "Polygon 0.88 conf", cost: "Auto-detected" },
      { name: "Balcony Railing (R1)", type: "Polygon 0.94 conf", cost: "Auto-detected" },
      { name: "Window Sills (Protected)", type: "Opening deduction", cost: "Subtracted" },
    ],
    totalEst: "100% Precision",
  },
];

export function InteractiveFacadeShowcase() {
  const [selectedVariant, setSelectedVariant] = useState<StyleVariant>(VARIANTS[0]);

  return (
    <div className="rounded-3xl border border-stone-800/60 bg-gradient-to-b from-stone-950 via-stone-900 to-stone-950 text-white shadow-2xl p-6 sm:p-8 lg:p-10 relative overflow-hidden">
      {/* Background ambient light */}
      <div
        className="absolute top-0 right-1/4 w-96 h-96 rounded-full blur-[100px] pointer-events-none opacity-20"
        style={{ backgroundColor: selectedVariant.accentColor }}
      />

      {/* Top Banner */}
      <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between pb-8 border-b border-stone-800/80 gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-mono font-medium bg-white/10 text-stone-300 border border-white/10">
            <Sparkles className="h-3.5 w-3.5 text-amber-400" />
            Live Interactive Studio Proof
          </div>
          <h3 className="font-display text-2xl sm:text-3xl lg:text-4xl font-semibold tracking-tight mt-2 text-white">
            Experience the transformation in real time
          </h3>
          <p className="text-stone-400 text-sm mt-1 max-w-xl">
            Click any renovation theme below to swap the concept, preview real material assignments, and see instant cost estimates.
          </p>
        </div>

        {/* Live Estimate Card */}
        <div className="rounded-2xl border border-stone-800 bg-stone-950/80 p-4 px-6 shrink-0 flex items-center gap-4">
          <div className="h-10 w-10 rounded-xl bg-amber-500/10 text-amber-400 flex items-center justify-center border border-amber-500/20">
            <Calculator className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] font-mono uppercase tracking-wider text-stone-500 block">
              Estimated Budget
            </span>
            <span className="text-2xl font-display font-semibold text-emerald-400">
              {selectedVariant.totalEst}
            </span>
          </div>
        </div>
      </div>

      {/* Concept Switcher Tabs */}
      <div className="relative z-10 mt-6 grid sm:grid-cols-3 gap-3">
        {VARIANTS.map((v) => {
          const isSelected = v.id === selectedVariant.id;
          return (
            <button
              key={v.id}
              type="button"
              onClick={() => setSelectedVariant(v)}
              className={`p-4 rounded-2xl text-left border transition-all duration-300 relative flex flex-col justify-between ${
                isSelected
                  ? "border-amber-400/80 bg-stone-900/90 shadow-lg shadow-black/40 ring-1 ring-amber-400/30"
                  : "border-stone-800/80 bg-stone-950/40 text-stone-400 hover:border-stone-700 hover:text-stone-200"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-white flex items-center gap-2">
                  <span
                    className="h-3 w-3 rounded-full shrink-0 shadow-sm"
                    style={{ backgroundColor: v.accentColor }}
                  />
                  {v.name}
                </span>
                {isSelected && (
                  <span className="flex h-5 w-5 rounded-full bg-amber-400 text-stone-950 items-center justify-center">
                    <Check className="h-3 w-3 stroke-[3]" />
                  </span>
                )}
              </div>
              <p className="text-xs text-stone-400 mt-2 line-clamp-2 leading-relaxed">
                {v.tagline}
              </p>
            </button>
          );
        })}
      </div>

      {/* Interactive Stage & Material Inspector */}
      <div className="relative z-10 mt-8 grid lg:grid-cols-12 gap-8 items-center">
        {/* Left: Auto-peek Comparison Canvas */}
        <div className="lg:col-span-8 rounded-2xl overflow-hidden ring-1 ring-stone-800 shadow-2xl bg-black">
          <BeforeAfterSlider
            key={selectedVariant.id}
            beforeSrc="/demo/before.jpg"
            afterSrc={selectedVariant.afterImage}
            beforeLabel="Original House"
            afterLabel={selectedVariant.name}
            className="aspect-[16/10] w-full"
            rounded="rounded-2xl"
          />
        </div>

        {/* Right: Real Material Bill of Quantities */}
        <div className="lg:col-span-4 rounded-2xl border border-stone-800/80 bg-stone-950/60 p-6 flex flex-col justify-between self-stretch">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-stone-800 text-xs font-mono text-stone-400">
              <span className="uppercase tracking-wider">Surface Breakdown</span>
              <span className="text-amber-400">Active Concept</span>
            </div>

            <div className="mt-4 space-y-3">
              {selectedVariant.materials.map((m, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-xl border border-stone-800/60 bg-stone-900/40 flex items-center justify-between"
                >
                  <div>
                    <p className="text-xs font-semibold text-stone-200">{m.name}</p>
                    <p className="text-[11px] font-mono text-stone-500 mt-0.5">{m.type}</p>
                  </div>
                  <span className="text-xs font-mono font-semibold text-emerald-400 shrink-0">
                    {m.cost}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-stone-800/80 text-xs text-stone-400 space-y-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>Zero-hallucination structure guarantee</span>
            </div>
            <p className="text-[11px] text-stone-500 leading-normal">
              Every region connects to real manufacturer coverage rates, labor formulas, and Indian Rupees.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

