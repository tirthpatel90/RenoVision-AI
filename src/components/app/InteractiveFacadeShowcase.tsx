"use client";

// InteractiveFacadeShowcase — switch real renovation themes and see synchronized
// before/after renders, animejs-animated BoQ breakdowns, and rolling INR budgets.

import { useEffect, useRef, useState } from "react";
import { animate, stagger } from "animejs";
import { BeforeAfterSlider } from "./BeforeAfterSlider";
import { AnimeCounter } from "@/components/AnimeCounter";
import { formatINR } from "@/lib/money";
import { Check, Calculator, ShieldCheck } from "lucide-react";

interface StyleVariant {
  id: string;
  name: string;
  tagline: string;
  afterImage: string;
  accentColor: string;
  materials: { name: string; type: string; cost: string }[];
  totalAmountINR: number | null;
  totalLabel: string;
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
    totalAmountINR: 142000,
    totalLabel: "₹1,42,000",
  },
  {
    id: "nordic-minimal",
    name: "Modern Charcoal & Sand",
    tagline: "Granite texture finishes with dark charcoal trim and toughened glass balcony",
    afterImage: "/gallery/verify-08-design.png",
    accentColor: "#3D4449",
    materials: [
      { name: "Charcoal Slate Cladding", type: "Accent Columns", cost: "₹56,000" },
      { name: "Limestone Off-White", type: "Facade Body", cost: "₹38,000" },
      { name: "Toughened Glass Railing", type: "Balcony Upgrade", cost: "₹28,500" },
    ],
    totalAmountINR: 168500,
    totalLabel: "₹1,68,500",
  },
  {
    id: "ai-detection",
    name: "AI Polygon Boundary Mapping",
    tagline: "Inspect how surface regions and openings are detected before rendering",
    afterImage: "/gallery/verify-06-regions.png",
    accentColor: "#C98A58",
    materials: [
      { name: "Ground Wall (W1)", type: "Polygon 0.88 conf", cost: "Auto-detected" },
      { name: "Balcony Railing (R1)", type: "Polygon 0.94 conf", cost: "Auto-detected" },
      { name: "Window Sills (Protected)", type: "Opening deduction", cost: "Subtracted" },
    ],
    totalAmountINR: null,
    totalLabel: "100% Mapped",
  },
];

export function InteractiveFacadeShowcase() {
  const [selectedVariant, setSelectedVariant] = useState<StyleVariant>(VARIANTS[0]);
  const boqRef = useRef<HTMLDivElement>(null);

  // Staggered Anime.js material line entrance when swapping renovation concepts
  useEffect(() => {
    const container = boqRef.current;
    if (!container) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const rows = container.querySelectorAll(".boq-row");
    const anim = animate(rows, {
      opacity: [0, 1],
      translateX: [12, 0],
      duration: 420,
      delay: stagger(70),
      ease: "outCubic",
    });

    return () => {
      anim.revert();
    };
  }, [selectedVariant.id]);

  return (
    <div className="rounded-2xl border border-stone-800 bg-[#111214] text-white shadow-2xl p-6 sm:p-8 lg:p-10 relative overflow-hidden">
      {/* Header */}
      <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between pb-8 border-b border-stone-800 gap-4">
        <div>
          <h3 className="font-display text-2xl sm:text-3xl lg:text-4xl font-semibold tracking-tight text-white">
            Compare concepts and costs side by side
          </h3>
          <p className="text-stone-400 text-sm mt-2 max-w-xl leading-relaxed">
            Switch between material themes or inspect AI polygon boundaries, and watch quantities and estimated totals update together.
          </p>
        </div>

        {/* Rolling INR Budget Readout */}
        <div className="rounded-xl border border-stone-800 bg-stone-950/90 p-4 px-5 shrink-0 flex items-center gap-4">
          <div className="h-10 w-10 rounded-lg bg-[#c98a58]/15 text-[#c98a58] flex items-center justify-center border border-[#c98a58]/25">
            <Calculator className="h-5 w-5" aria-hidden />
          </div>
          <div>
            <span className="text-xs text-stone-400 block">Estimated budget</span>
            <span className="text-2xl font-display font-semibold text-emerald-400 tabular-nums">
              {selectedVariant.totalAmountINR != null ? (
                <AnimeCounter
                  value={selectedVariant.totalAmountINR}
                  from={selectedVariant.totalAmountINR}
                  duration={650}
                  formatter={formatINR}
                />
              ) : (
                selectedVariant.totalLabel
              )}
            </span>
          </div>
        </div>
      </div>

      {/* Concept Switcher Tabs */}
      <div className="relative z-10 mt-6 grid sm:grid-cols-3 gap-3" role="tablist" aria-label="Renovation concepts">
        {VARIANTS.map((v) => {
          const isSelected = v.id === selectedVariant.id;
          return (
            <button
              key={v.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setSelectedVariant(v)}
              className={`p-4 rounded-xl text-left border transition-colors duration-200 flex flex-col justify-between ${
                isSelected
                  ? "border-[#e08b52] bg-stone-900 text-white"
                  : "border-stone-800 bg-stone-950/50 text-stone-400 hover:border-stone-700 hover:text-stone-200"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-white flex items-center gap-2">
                  <span
                    className="h-3 w-3 rounded-full shrink-0 border border-white/20"
                    style={{ backgroundColor: v.accentColor }}
                  />
                  {v.name}
                </span>
                {isSelected && (
                  <span className="flex h-5 w-5 rounded-full bg-[#e08b52] text-[#08090b] items-center justify-center shrink-0">
                    <Check className="h-3 w-3 stroke-[3]" aria-hidden />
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
      <div className="relative z-10 mt-8 grid lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 rounded-xl overflow-hidden border border-stone-800 bg-black">
          <BeforeAfterSlider
            key={selectedVariant.id}
            beforeSrc="/demo/before.jpg"
            afterSrc={selectedVariant.afterImage}
            beforeLabel="Original House"
            afterLabel={selectedVariant.name}
            className="aspect-[16/10] w-full"
            rounded="rounded-xl"
          />
        </div>

        {/* Right: Surface Breakdown */}
        <div className="lg:col-span-4 rounded-xl border border-stone-800 bg-stone-950/75 p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-stone-800 text-xs text-stone-400">
              <span className="font-medium text-stone-200">Surface breakdown</span>
              <span className="text-[#c98a58]">Active concept</span>
            </div>

            <div ref={boqRef} className="mt-4 space-y-2.5">
              {selectedVariant.materials.map((m, idx) => (
                <div
                  key={`${selectedVariant.id}-${idx}`}
                  className="boq-row p-3 rounded-lg border border-stone-800/80 bg-stone-900/60 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-stone-100 truncate">{m.name}</p>
                    <p className="text-[11px] text-stone-400 mt-0.5">{m.type}</p>
                  </div>
                  <span className="text-xs font-mono font-semibold tabular-nums text-emerald-400 shrink-0">
                    {m.cost}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-stone-800 text-xs text-stone-400 space-y-2">
            <div className="flex items-center gap-2 text-stone-200">
              <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden />
              <span>Structure-preserving boundary lock</span>
            </div>
            <p className="text-[11px] text-stone-400 leading-relaxed">
              Every region maps directly to supplier coverage rates, wastage percentages, and Indian Rupee costs.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
