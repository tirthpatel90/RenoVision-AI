"use client";

// ArchitecturalScrollytelling — 6-stage interactive architectural journey.
// Powered by GSAP ScrollTrigger (scrubbed vertical progress rail + bidirectional stage triggers)
// paired with animejs spec-matrix micro-choreography and sticky viewport transitions.

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { animate, stagger } from "animejs";
import { CheckCircle2 } from "lucide-react";
import { useSmoothScroll } from "@/components/SmoothScrollProvider";

gsap.registerPlugin(ScrollTrigger);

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
      "A clear front-facing smartphone photo from the street is all that's needed. Our analyzer evaluates facade perspective, checks lighting contrast, and verifies framing before polygon mapping.",
    screenImage: "/gallery/verify-10-upload.png",
    specs: [
      { label: "Perspective Check", value: "Auto-evaluated" },
      { label: "Image Quality", value: "Sharpness verified" },
      { label: "Orientation", value: "Normalized" },
    ],
    highlight: "Bad angles and low-light frames are flagged immediately.",
  },
  {
    id: "stage-2",
    stepNum: "02",
    badge: "Surface Mapping",
    title: "AI Surface Mapping",
    subtitle: "Sub-pixel polygon boundaries for every exterior element",
    description:
      "Walls, balconies, parapets, pillars, and door trims are separated into editable polygons. Windows and openings are automatically protected so new materials never bleed onto glass.",
    screenImage: "/gallery/verify-06-regions.png",
    specs: [
      { label: "Detected Classes", value: "Wall, Pillar, Balcony, Parapet" },
      { label: "Openings", value: "Windows subtracted" },
      { label: "Manual Control", value: "Vertex-level editing" },
    ],
    highlight: "Clean boundary masks — refine any edge by dragging vertices.",
  },
  {
    id: "stage-3",
    stepNum: "03",
    badge: "Building Catalog",
    title: "Material Specification",
    subtitle: "Real finishes with manufacturer coverage & wastage rules",
    description:
      "Assign paints, natural stone cladding, exterior tiles, textures, railings, and facade panels. Every catalog item carries coverage area, standard wastage allowances, and editable INR rates.",
    screenImage: "/gallery/verify-08-design.png",
    specs: [
      { label: "Categories", value: "Paint, Stone, Tiles, Glass, Panels" },
      { label: "Wastage Factor", value: "Explicit per category" },
      { label: "Unit Rates", value: "INR editable" },
    ],
    highlight: "Real building materials — not vague texture adjectives.",
  },
  {
    id: "stage-4",
    stepNum: "04",
    badge: "Geometry-Locked Render",
    title: "Structure-Preserving Visualization",
    subtitle: "See your actual house renovated, keeping roof & windows intact",
    description:
      "Generic AI generators replace your building with an imaginary mansion. RenoVision locks your structural lines, rooflines, columns, and openings — only the assigned surfaces transform.",
    screenImage: "/gallery/verify-05-visualize.png",
    specs: [
      { label: "Roofline", value: "Preserved" },
      { label: "Window Geometry", value: "Locked" },
      { label: "Concept Versions", value: "Side-by-side" },
    ],
    highlight: "Your exact house renovated — never a stock-photo fantasy.",
  },
  {
    id: "stage-5",
    stepNum: "05",
    badge: "Cost Engine",
    title: "Transparent Cost & Quantity Engine",
    subtitle: "Areas, litres, boxes, and labor calculated with visible math",
    description:
      "Estimated surface areas drive required material quantities (litres of paint, boxes of tiles, running feet of railing), wastage buffers, and market labor rates with low–high budget ranges.",
    screenImage: "/gallery/verify-03-estimate.png",
    specs: [
      { label: "Currency Format", value: "INR (Lakhs / Crores)" },
      { label: "Budget Spread", value: "Low to high range" },
      { label: "Rate Control", value: "Every formula editable" },
    ],
    highlight: "Adjust your main door dimension and every surface rescales live.",
  },
  {
    id: "stage-6",
    stepNum: "06",
    badge: "PDF Specification",
    title: "Contractor-Ready PDF Plan",
    subtitle: "Itemized renovation brief ready for supplier quotes",
    description:
      "Download a structured PDF you can hand directly to civil contractors, painters, and stone dealers — complete with visual comparisons, surface measurements, quantities, and rate assumptions.",
    screenImage: "/gallery/verify-04-report.png",
    specs: [
      { label: "Export Format", value: "Printable PDF dossier" },
      { label: "Bill of Quantities", value: "Material & labor breakdown" },
      { label: "Persistence", value: "Saved to your project" },
    ],
    highlight: "Walk into contractor meetings holding clear quantities and numbers.",
  },
];

export function ArchitecturalScrollytelling() {
  const [activeStageIndex, setActiveStageIndex] = useState(0);
  const sectionRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const stageRefs = useRef<(HTMLDivElement | null)[]>([]);
  const progressRailRef = useRef<HTMLDivElement>(null);
  const specsGridRef = useRef<HTMLDivElement>(null);
  const { scrollTo } = useSmoothScroll();

  // GSAP ScrollTrigger driving stage switches and vertical elevation progress rail
  useEffect(() => {
    const section = sectionRef.current;
    const list = listRef.current;
    if (!section || !list) return;

    const ctx = gsap.context(() => {
      if (progressRailRef.current) {
        gsap.fromTo(
          progressRailRef.current,
          { scaleY: 0 },
          {
            scaleY: 1,
            ease: "none",
            scrollTrigger: {
              trigger: list,
              start: "top 45%",
              end: "bottom 55%",
              scrub: 0.35,
            },
          }
        );
      }

      stageRefs.current.forEach((el, idx) => {
        if (!el) return;
        ScrollTrigger.create({
          trigger: el,
          start: "top 52%",
          end: "bottom 48%",
          onEnter: () => setActiveStageIndex(idx),
          onEnterBack: () => setActiveStageIndex(idx),
        });
      });
    }, section);

    return () => ctx.revert();
  }, []);

  // Anime.js micro-choreography on the sticky HUD spec matrix when stage changes
  useEffect(() => {
    const grid = specsGridRef.current;
    if (!grid) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const cells = grid.querySelectorAll(".hud-spec-cell");
    const anim = animate(cells, {
      opacity: [0.35, 1],
      translateY: [6, 0],
      duration: 360,
      delay: stagger(55),
      ease: "outCubic",
    });

    return () => {
      anim.revert();
    };
  }, [activeStageIndex]);

  const activeStage = STAGES[activeStageIndex];

  return (
    <div ref={sectionRef} className="relative py-20 lg:py-28 border-b border-border/60">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* Section Header */}
        <div className="max-w-2xl mb-14 lg:mb-18">
          <h2 className="font-display text-3xl sm:text-4xl lg:text-[2.65rem] leading-[1.12] font-semibold tracking-tight text-foreground">
            How a street photo becomes a contractor-ready renovation plan
          </h2>
          <p className="mt-4 text-base text-muted-foreground leading-relaxed">
            Follow each stage as surfaces are segmented, real materials assigned, geometry preserved, and bills of quantities calculated.
          </p>
        </div>

        {/* 2-Column Scrollytelling Container */}
        <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-start relative">
          {/* Left Column: Sticky Architectural Studio HUD */}
          <div className="hidden lg:block lg:col-span-6 lg:sticky lg:top-24 z-20">
            <div className="rounded-2xl border border-stone-800 bg-[#111214] text-white shadow-2xl p-6 relative overflow-hidden">
              {/* Scrubbed GSAP Vertical Elevation Rail */}
              <div className="absolute right-0 top-0 bottom-0 w-1 bg-stone-900" aria-hidden>
                <div
                  ref={progressRailRef}
                  className="w-full h-full bg-[#e08b52] origin-top"
                  style={{ transform: "scaleY(0)" }}
                />
              </div>

              {/* Stage Quick-Jump Telemetry Header */}
              <div className="flex items-center justify-between pb-4 border-b border-stone-800/90 text-xs font-mono">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  <span className="text-stone-200 tabular-nums">
                    Stage {activeStage.stepNum} of 06
                  </span>
                </div>
                {/* Quick Jump Pills */}
                <div className="flex items-center gap-1.5" role="tablist" aria-label="Jump to stage">
                  {STAGES.map((st, idx) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        const target = stageRefs.current[idx];
                        if (target) scrollTo(target, -120);
                      }}
                      className={`h-6 px-2 rounded text-[11px] font-mono tabular-nums transition-colors ${
                        idx === activeStageIndex
                          ? "bg-[#e08b52] text-[#08090b] font-semibold"
                          : "bg-stone-900 text-stone-400 hover:text-stone-200"
                      }`}
                      aria-label={`Jump to ${st.title}`}
                    >
                      {st.stepNum}
                    </button>
                  ))}
                </div>
              </div>

              {/* Dynamic Viewport Canvas (smooth opacity + transform transition) */}
              <div className="mt-5 relative aspect-[16/11] rounded-xl overflow-hidden bg-stone-950 border border-stone-800">
                {STAGES.map((st, idx) => {
                  const active = idx === activeStageIndex;
                  return (
                    <img
                      key={st.id}
                      src={st.screenImage}
                      alt={st.title}
                      className={`absolute inset-0 w-full h-full object-cover object-top transition-[opacity,transform] duration-500 ease-out ${
                        active ? "opacity-100 scale-100" : "opacity-0 scale-[1.02] pointer-events-none"
                      }`}
                    />
                  );
                })}

                <div className="absolute inset-0 bg-gradient-to-t from-stone-950/90 via-stone-950/15 to-transparent pointer-events-none" />

                <div className="absolute bottom-3 left-3 right-3 rounded-lg bg-stone-950/90 backdrop-blur-md border border-stone-800 px-3.5 py-2.5 text-xs flex items-center justify-between gap-3">
                  <span className="text-stone-200 font-medium">{activeStage.highlight}</span>
                  <span className="text-[#c98a58] text-[11px] font-mono shrink-0">
                    {activeStage.badge}
                  </span>
                </div>
              </div>

              {/* Technical Specifications Matrix */}
              <div ref={specsGridRef} className="mt-4 grid grid-cols-3 gap-2.5 text-xs">
                {activeStage.specs.map((s, idx) => (
                  <div
                    key={`${activeStage.id}-${idx}`}
                    className="hud-spec-cell rounded-xl border border-stone-800/90 bg-stone-900/70 px-3 py-2.5"
                  >
                    <span className="text-stone-400 block text-[11px]">{s.label}</span>
                    <span className="text-stone-100 font-medium mt-0.5 block truncate">
                      {s.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: Scrolling Narrative Cards */}
          <div ref={listRef} className="lg:col-span-6 space-y-12 lg:space-y-20 py-2">
            {STAGES.map((stage, idx) => {
              const isActive = idx === activeStageIndex;
              return (
                <div
                  key={stage.id}
                  ref={(el) => {
                    stageRefs.current[idx] = el;
                  }}
                  onClick={() => setActiveStageIndex(idx)}
                  className={`cursor-pointer transition-[border-color,background-color,opacity,box-shadow] duration-300 rounded-2xl p-6 sm:p-8 border ${
                    isActive
                      ? "border-primary/60 bg-card shadow-lg opacity-100"
                      : "border-border/70 bg-card/70 opacity-75 hover:opacity-100"
                  }`}
                >
                  {/* Step Marker (Sequence encodes genuine step number 01..06) */}
                  <div className="flex items-center justify-between mb-4">
                    <span
                      className={`text-xs font-mono font-semibold tabular-nums px-2.5 py-1 rounded-md transition-colors ${
                        isActive
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      Step {stage.stepNum}
                    </span>
                    <span className="text-xs font-medium text-muted-foreground">{stage.badge}</span>
                  </div>

                  <h3 className="font-display text-2xl sm:text-[1.75rem] font-semibold tracking-tight text-foreground">
                    {stage.title}
                  </h3>
                  <p className="text-sm font-medium text-primary mt-1">{stage.subtitle}</p>

                  <p className="mt-3.5 text-sm sm:text-base text-muted-foreground leading-relaxed">
                    {stage.description}
                  </p>

                  {/* Mobile Preview Image */}
                  <div className="mt-5 lg:hidden rounded-xl overflow-hidden border border-border">
                    <img
                      src={stage.screenImage}
                      alt={stage.title}
                      className="w-full aspect-[16/10] object-cover object-top"
                    />
                  </div>

                  <div className="mt-5 pt-4 border-t border-border/70 grid sm:grid-cols-3 gap-2">
                    {stage.specs.map((item, i) => (
                      <div key={i} className="flex items-start gap-1.5 text-xs text-foreground/85">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" aria-hidden />
                        <div>
                          <span className="font-medium block text-foreground">{item.label}</span>
                          <span className="text-muted-foreground">{item.value}</span>
                        </div>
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
