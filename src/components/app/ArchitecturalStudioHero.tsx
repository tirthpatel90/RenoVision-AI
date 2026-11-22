"use client";

// Interactive Architectural Elevation Studio Hero Component
// Shows a live blueprint/elevation wireframe overlaying real renovation materials
// with hoverable architectural inspection pins, material swatches, and smooth motion.

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Sparkles, Layers, ShieldCheck, Ruler, Eye, Compass, MoveRight } from "lucide-react";
import { BeforeAfterSlider } from "./BeforeAfterSlider";

interface InspectionPoint {
  id: string;
  x: number; // percentage
  y: number; // percentage
  label: string;
  category: "Wall" | "Balcony" | "Window" | "Roof";
  material: string;
  estimate: string;
  specs: string;
}

const INSPECTION_POINTS: InspectionPoint[] = [
  {
    id: "wall-cladding",
    x: 28,
    y: 42,
    label: "Main Facade Accent",
    category: "Wall",
    material: "Terracotta Split-Face Stone & Weatherproof Olive",
    estimate: "₹42,800 · 340 sq ft",
    specs: "Grade-A Quartzite Cladding, zero-efflorescence sealant",
  },
  {
    id: "balcony-railing",
    x: 72,
    y: 35,
    label: "Cantilever Balcony",
    category: "Balcony",
    material: "12mm Toughened Glass & SS304 Handrail",
    estimate: "₹28,500 · 22 Rft",
    specs: "Laminated structural glazing with concealed base shoe",
  },
  {
    id: "parapet-detail",
    x: 48,
    y: 18,
    label: "Parapet Coping",
    category: "Roof",
    material: "Granite Drip-Edge Coping",
    estimate: "₹14,200 · 48 Rft",
    specs: "Pre-moulded drip throat prevents rainwater streak staining",
  },
];

const PRESET_CONCEPTS = [
  {
    id: "warm-terracotta",
    name: "Earthy Terracotta & Olive",
    palette: ["#B85D38", "#5A6855", "#E8E2D5", "#2E2A27"],
    description: "Handcrafted stone split-face cladding with warm architectural earth tones.",
  },
  {
    id: "nordic-charcoal",
    name: "Nordic Charcoal & Teak",
    palette: ["#24282B", "#9B6438", "#EFEFEA", "#4A525A"],
    description: "Deep textured slates with warm fluted timber accents and matte black trim.",
  },
  {
    id: "coastal-sand",
    name: "Sandstone & Brass Trim",
    palette: ["#D4B996", "#FAF7F2", "#8A7D71", "#C59B27"],
    description: "Jaisalmer honed sandstone panels paired with lime-plaster finish.",
  },
];

export function ArchitecturalStudioHero() {
  const [activePoint, setActivePoint] = useState<InspectionPoint | null>(INSPECTION_POINTS[0]);
  const [selectedConcept, setSelectedConcept] = useState(0);
  const [blueprintMode, setBlueprintMode] = useState(false);

  return (
    <div className="relative rounded-3xl border border-stone-800/20 dark:border-stone-200/10 bg-gradient-to-b from-stone-900 via-stone-950 to-stone-950 text-white shadow-2xl overflow-hidden">
      {/* Subtle blueprint grid overlay */}
      <div
        className={`absolute inset-0 pointer-events-none transition-opacity duration-700 ${
          blueprintMode ? "opacity-35" : "opacity-10"
        }`}
        style={{
          backgroundImage: `
            linear-gradient(to right, rgba(255,255,255,0.08) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(255,255,255,0.08) 1px, transparent 1px)
          `,
          backgroundSize: "32px 32px",
        }}
      />

      {/* Studio Header Bar */}
      <div className="relative z-10 flex flex-wrap items-center justify-between border-b border-stone-800/80 px-6 py-4 gap-4 backdrop-blur-md bg-stone-950/60">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-400">
            <Compass className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono tracking-widest text-amber-400 uppercase">
                Interactive Model View
              </span>
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            </div>
            <p className="text-xs text-stone-400">Real Scale · 1:1 Elevation Geometry</p>
          </div>
        </div>

        {/* Blueprint Toggle Button */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setBlueprintMode(!blueprintMode)}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
              blueprintMode
                ? "bg-amber-500 text-stone-950 shadow-md shadow-amber-500/20 font-semibold"
                : "bg-stone-900 border border-stone-700/60 text-stone-300 hover:text-white"
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            {blueprintMode ? "CAD Blueprint: ON" : "CAD Blueprint: OFF"}
          </button>
        </div>
      </div>

      {/* Main Interactive Stage */}
      <div className="relative grid lg:grid-cols-12 gap-0 items-stretch">
        {/* Left: Viewport with Interactive Pins */}
        <div className="lg:col-span-8 relative p-4 sm:p-6 flex flex-col justify-center">
          <div className="relative rounded-2xl overflow-hidden ring-1 ring-white/10 shadow-inner">
            <BeforeAfterSlider
              beforeSrc="/demo/before.jpg"
              afterSrc="/demo/after.png"
              beforeLabel="Current Facade"
              afterLabel="Generated Renovation Concept"
              className="aspect-[16/10] w-full"
              rounded="rounded-2xl"
            />

            {/* Architectural Inspection Pins */}
            <div className="absolute inset-0 pointer-events-none">
              {INSPECTION_POINTS.map((pt) => {
                const isSelected = activePoint?.id === pt.id;
                return (
                  <div
                    key={pt.id}
                    className="absolute pointer-events-auto"
                    style={{ left: `${pt.x}%`, top: `${pt.y}%`, transform: "translate(-50%, -50%)" }}
                  >
                    <button
                      type="button"
                      onClick={() => setActivePoint(pt)}
                      className={`group relative flex items-center justify-center transition-all duration-300 ${
                        isSelected ? "scale-110" : "hover:scale-105"
                      }`}
                      aria-label={`Inspect ${pt.label}`}
                    >
                      {/* Pulse Ring */}
                      <span
                        className={`absolute -inset-2 rounded-full transition-opacity duration-300 ${
                          isSelected
                            ? "bg-amber-400/30 animate-ping"
                            : "bg-white/10 group-hover:bg-white/20 opacity-0 group-hover:opacity-100"
                        }`}
                      />
                      {/* Central Pin */}
                      <span
                        className={`h-7 w-7 rounded-full flex items-center justify-center shadow-lg backdrop-blur-md transition-all ${
                          isSelected
                            ? "bg-amber-400 text-stone-950 font-bold ring-4 ring-amber-400/40"
                            : "bg-stone-900/90 text-stone-200 border border-stone-600/80 hover:border-amber-400"
                        }`}
                      >
                        <Ruler className="h-3.5 w-3.5" />
                      </span>

                      {/* Micro Callout on Desktop */}
                      <span className="hidden sm:inline-block ml-2 px-2 py-0.5 rounded-md bg-stone-900/90 border border-stone-700/80 text-[10px] font-mono text-stone-200 shadow-lg backdrop-blur-sm whitespace-nowrap">
                        {pt.label}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Live Dimension Callouts */}
            <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-[11px] font-mono text-stone-400/80 pointer-events-none bg-stone-950/70 backdrop-blur-md px-3 py-1.5 rounded-lg border border-stone-800">
              <span className="flex items-center gap-1.5">
                <Ruler className="h-3 w-3 text-amber-400" /> Ground Floor: 10' 6" Slab Height
              </span>
              <span className="hidden sm:inline">First Floor: 9' 8" Slab Height</span>
              <span>Total Facade: ~1,420 sq ft</span>
            </div>
          </div>
        </div>

        {/* Right: Architectural Material & Specification Inspector */}
        <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-stone-800/80 p-6 flex flex-col justify-between bg-stone-900/40 backdrop-blur-sm">
          <div>
            <div className="flex items-center justify-between text-xs text-stone-400 pb-3 border-b border-stone-800">
              <span className="uppercase tracking-wider font-mono text-stone-500">
                Material Inspector
              </span>
              <span className="text-amber-400/90 font-mono">
                {activePoint?.category ?? "Structural"}
              </span>
            </div>

            {/* Active Pin Details */}
            <AnimatePresence mode="wait">
              {activePoint && (
                <motion.div
                  key={activePoint.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                  className="mt-4"
                >
                  <h4 className="text-lg font-serif font-medium text-stone-100">
                    {activePoint.label}
                  </h4>
                  <p className="mt-1 text-sm text-amber-200/90 font-medium">
                    {activePoint.material}
                  </p>
                  <p className="mt-2 text-xs text-stone-400 leading-relaxed">
                    {activePoint.specs}
                  </p>

                  <div className="mt-4 rounded-xl border border-stone-800 bg-stone-950/80 p-3">
                    <span className="text-[10px] uppercase tracking-wider font-mono text-stone-500">
                      Calculated Quantity & Indicative Cost
                    </span>
                    <p className="mt-1 text-sm font-mono font-semibold text-emerald-400">
                      {activePoint.estimate}
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Renovation Style Palettes */}
            <div className="mt-6 pt-5 border-t border-stone-800">
              <span className="text-xs uppercase tracking-wider font-mono text-stone-400 block mb-3">
                Curated Renovation Palette
              </span>
              <div className="space-y-2">
                {PRESET_CONCEPTS.map((c, idx) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedConcept(idx)}
                    className={`w-full text-left p-2.5 rounded-xl border transition-all flex items-center justify-between ${
                      selectedConcept === idx
                        ? "border-amber-500/70 bg-amber-500/10 text-white ring-1 ring-amber-500/30"
                        : "border-stone-800/80 bg-stone-950/40 text-stone-400 hover:border-stone-700 hover:text-stone-300"
                    }`}
                  >
                    <div>
                      <p className="text-xs font-medium text-stone-200">{c.name}</p>
                      <div className="mt-1.5 flex gap-1">
                        {c.palette.map((color, i) => (
                          <span
                            key={i}
                            className="h-3 w-5 rounded-sm border border-stone-700/60 shadow-sm"
                            style={{ backgroundColor: color }}
                          />
                        ))}
                      </div>
                    </div>
                    {selectedConcept === idx && (
                      <span className="text-[11px] font-mono text-amber-400 font-semibold">Active</span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Quick Callout Footer */}
          <div className="mt-6 pt-4 border-t border-stone-800 flex items-center justify-between text-xs text-stone-400">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              100% Structural Preservation
            </span>
            <span className="text-stone-500 font-mono">No Hallucinations</span>
          </div>
        </div>
      </div>
    </div>
  );
}

