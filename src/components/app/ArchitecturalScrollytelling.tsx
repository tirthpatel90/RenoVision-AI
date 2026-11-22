"use client";

// Interactive Architectural Scrollytelling Journey
// As the user scrolls through the 6 renovation stages, the left side remains sticky,
// morphing real CAD blueprints, region detections, materials, and live estimates synchronously.

import { useRef, useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Upload,
  ScanSearch,
  Palette,
  Sparkles,
  Calculator,
  FileText,
  CheckCircle2,
  ShieldAlert,
  ArrowRight,
} from "lucide-react";

interface JourneyStage {
  id: string;
  stepNum: string;
  badge: string;
  title: string;
  subtitle: string;
  description: string;
  screenImage: string;
  specs: { label: string; value: string }[];
  highlight: string;
}

const STAGES: JourneyStage[] = [
  {
    id: "stage-1",
    stepNum: "01",
    badge: "Optical Quality Gate",
    title: "Upload & Perspective Check",
    subtitle: "Perspective tilt & lighting verification before planning begins",
    description:
      "A simple smartphone photo from the street is all that's required. Our camera analyzer calculates facade perspective, corrects barrel distortion, and ensures lighting is optimal for precision polygon mapping.",
    screenImage: "/gallery/verify-10-upload.png",
    specs: [
      { label: "Perspective Distortion", value: "Auto-Corrected" },
      { label: "Resolution Check", value: "Min 1080p Pass" },
      { label: "Exif Orientation", value: "Normalized" },
    ],
    highlight: "Zero guesswork — bad angles are flagged immediately.",
  },
  {
    id: "stage-2",
    stepNum: "02",
    badge: "Neural Segmentation Engine",
    title: "AI Surface Mapping",
    subtitle: "Sub-pixel polygon boundaries for every architectural element",
    description:
      "Walls, cantilever balconies, parapets, pillars, and window sills are segmented into discrete spatial polygons. Protected architectural elements like glass windows are automatically subtracted from wall masks so no paint or cladding bleeds onto them.",
    screenImage: "/gallery/verify-06-regions.png",
    specs: [
      { label: "Region Classes", value: "Wall, Pillar, Balcony, Parapet" },
      { label: "Boundary Deduction", value: "Windows & Openings Subtracted" },
      { label: "Manual Override", value: "Interactive Vertex Dragging" },
    ],
    highlight: "100% spatial precision — materials never bleed onto glass.",
  },
  {
    id: "stage-3",
    stepNum: "03",
    badge: "Verified Building Catalog",
    title: "Material Specification",
    subtitle: "Real-world textures from verified manufacturers",
    description:
      "Assign real materials: Asian Paints weatherproof exterior emulsions, natural split-face quartzite cladding, honed granite coping, and 12mm structural glass railings. Every material carries manufacturer-certified coverage, wastage allowances, and square-foot rates.",
    screenImage: "/gallery/verify-08-design.png",
    specs: [
      { label: "Material Types", value: "Stone, Tiles, Paint, Glass, Louvers" },
      { label: "Wastage Allowance", value: "8% to 15% Standard" },
      { label: "Color Accuracy", value: "Lab Color Matched" },
    ],
    highlight: "Real building supplies — not fantasy AI textures.",
  },
  {
    id: "stage-4",
    stepNum: "04",
    badge: "Geometry-Locked Synthesis",
    title: "Structure-Preserving Visualization",
    subtitle: "See your actual home renovated, retaining every window & beam",
    description:
      "Unlike generic AI image generators that invent new windows, change rooflines, or replace your house with a Californian mansion, RenoVision is strictly geometry-locked. Your masonry, window placements, and structural columns remain identical — only the surface materials change.",
    screenImage: "/gallery/verify-05-visualize.png",
    specs: [
      { label: "Roofline Retention", value: "100% Locked" },
      { label: "Window Frame Geometry", value: "Preserved" },
      { label: "Lighting & Shadows", value: "Photorealistic Recalculation" },
    ],
    highlight: "Your exact house renovated — not an AI hallucination.",
  },
  {
    id: "stage-5",
    stepNum: "05",
    badge: "Paise-Accurate Costing",
    title: "Transparent Cost & Quantity Engine",
    subtitle: "Areas, material litres, boxes, and labor rates calculated",
    description:
      "Surface area measurement drives required material quantities (litres of paint, boxes of tiles, running feet of railing), calculated wastage margins, and market labor rates. Every line item is completely visible and customizable.",
    screenImage: "/gallery/verify-03-estimate.png",
    specs: [
      { label: "Currency Support", value: "INR (Indian Numbering Format)" },
      { label: "Variance Band", value: "Low (-10%) to High (+15%)" },
      { label: "Labor Rates", value: "Per Sq Ft / Per Rft Basis" },
    ],
    highlight: "Every single rate is editable in your final calculation.",
  },
  {
    id: "stage-6",
    stepNum: "06",
    badge: "Dossier Export",
    title: "Contractor-Ready PDF Plan",
    subtitle: "Professional renovation dossier ready for bidding",
    description:
      "Export a comprehensive PDF dossier you can hand directly to civil contractors, painters, and stone suppliers. Includes side-by-side design comparisons, region takeoffs, bills of quantities, and material brand recommendations.",
    screenImage: "/gallery/verify-04-report.png",
    specs: [
      { label: "PDF Vector Format", value: "High-Res Printable" },
      { label: "Bill of Quantities", value: "Itemized Contractor Takeoff" },
      { label: "Source of Truth", value: "Database Persisted" },
    ],
    highlight: "Walk into contractor negotiations holding all the numbers.",
  },
];

export function ArchitecturalScrollytelling() {
  const [activeStageIndex, setActiveStageIndex] = useState(0);
  const stageRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const handleScroll = () => {
      const scrollPos = window.scrollY + window.innerHeight * 0.45;
      stageRefs.current.forEach((el, index) => {
        if (!el) return;
        const top = el.offsetTop;
        const height = el.offsetHeight;
        if (scrollPos >= top && scrollPos < top + height) {
          setActiveStageIndex(index);
        }
      });
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const activeStage = STAGES[activeStageIndex];

  return (
    <div className="relative py-16 lg:py-24 border-b border-border/60">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* Section Header */}
        <div className="text-center max-w-2xl mx-auto mb-16 lg:mb-20">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-xs font-mono font-medium text-primary mb-3">
            <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
            End-To-End Architecture Engine
          </div>
          <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight">
            How a photo becomes a contractor-ready renovation plan
          </h2>
          <p className="mt-4 text-base text-muted-foreground leading-relaxed">
            Scroll down to watch our AI pipeline detect surfaces, assign real materials, preserve architectural geometry, and generate complete bills of quantities.
          </p>
        </div>

        {/* 2-Column Scrollytelling Container */}
        <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-start relative">
          {/* Left Column: Interactive Sticky Interactive Canvas */}
          <div className="hidden lg:block lg:col-span-6 lg:sticky lg:top-28 z-20">
            <div className="rounded-3xl border border-stone-800 bg-stone-950 text-white shadow-2xl p-6 relative overflow-hidden ring-1 ring-white/10">
              {/* Telemetry Header */}
              <div className="flex items-center justify-between pb-4 border-b border-stone-800 text-xs font-mono">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="text-stone-300">STAGE {activeStage.stepNum} OF 06</span>
                </div>
                <span className="text-amber-400 uppercase tracking-wider">{activeStage.badge}</span>
              </div>

              {/* Dynamic Viewport Canvas */}
              <div className="mt-5 relative aspect-[16/11] rounded-2xl overflow-hidden bg-stone-900 border border-stone-800/80 shadow-inner">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeStage.id}
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 1.02 }}
                    transition={{ duration: 0.35, ease: "easeOut" }}
                    className="absolute inset-0"
                  >
                    <img
                      src={activeStage.screenImage}
                      alt={activeStage.title}
                      className="w-full h-full object-cover object-top"
                    />

                    {/* Gradient Vignette */}
                    <div className="absolute inset-0 bg-gradient-to-t from-stone-950/80 via-transparent to-transparent pointer-events-none" />

                    {/* Floating HUD Callout */}
                    <div className="absolute bottom-3 left-3 right-3 rounded-xl bg-stone-950/85 backdrop-blur-md border border-stone-800/90 p-3 text-xs flex items-center justify-between">
                      <span className="font-mono text-stone-300 font-medium">
                        {activeStage.highlight}
                      </span>
                      <span className="text-amber-400 text-[10px] font-mono shrink-0 ml-2">
                        ACTIVE HUD
                      </span>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Technical Specifications Matrix */}
              <div className="mt-5 grid grid-cols-3 gap-2 text-[11px] font-mono">
                {activeStage.specs.map((s, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-stone-800/80 bg-stone-900/60 p-2.5 text-center"
                  >
                    <span className="text-stone-500 block text-[9px] uppercase tracking-wider">
                      {s.label}
                    </span>
                    <span className="text-stone-200 font-semibold mt-0.5 block truncate">
                      {s.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: Scrolling Narrative Steps */}
          <div className="lg:col-span-6 space-y-24 py-4">
            {STAGES.map((stage, idx) => {
              const isActive = idx === activeStageIndex;
              return (
                <div
                  key={stage.id}
                  ref={(el) => {
                    stageRefs.current[idx] = el;
                  }}
                  className={`transition-all duration-500 rounded-3xl p-6 sm:p-8 border ${
                    isActive
                      ? "border-primary/50 bg-card shadow-xl shadow-stone-900/5 ring-1 ring-primary/20"
                      : "border-border/60 bg-card/60 opacity-60 hover:opacity-100"
                  }`}
                >
                  {/* Step Header */}
                  <div className="flex items-center justify-between mb-4">
                    <span
                      className={`text-sm font-mono font-bold px-3 py-1 rounded-full ${
                        isActive
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      STAGE {stage.stepNum}
                    </span>
                    <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider">
                      {stage.badge}
                    </span>
                  </div>

                  <h3 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
                    {stage.title}
                  </h3>
                  <p className="text-sm font-medium text-primary mt-1">{stage.subtitle}</p>

                  <p className="mt-4 text-sm sm:text-base text-muted-foreground leading-relaxed">
                    {stage.description}
                  </p>

                  {/* Mobile Preview Image (visible only on mobile when sticky HUD is hidden) */}
                  <div className="mt-6 lg:hidden rounded-2xl overflow-hidden border border-border shadow-md">
                    <img
                      src={stage.screenImage}
                      alt={stage.title}
                      className="w-full aspect-[16/10] object-cover object-top"
                    />
                  </div>

                  {/* Key Highlights List */}
                  <div className="mt-6 pt-5 border-t border-border/70 space-y-2">
                    {stage.specs.map((item, i) => (
                      <div key={i} className="flex items-center gap-2 text-xs sm:text-sm text-foreground/80">
                        <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                        <span className="font-medium text-foreground">{item.label}:</span>
                        <span className="text-muted-foreground">{item.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

