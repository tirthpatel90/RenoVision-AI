"use client";

// HeroInteractiveStage — flagship multi-mode architectural preview frame.
// Combines GSAP 3D pointer perspective tilt, Anime.js polygon scan choreography,
// CAD elevation self-drafting SVG, and live tabular INR takeoff telemetry.

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { animate, stagger } from "animejs";
import { BeforeAfterSlider } from "@/components/app/BeforeAfterSlider";
import { ArchitecturalBlueprintSvg } from "@/components/ArchitecturalBlueprintSvg";
import { AnimeCounter } from "@/components/AnimeCounter";
import { formatINR } from "@/lib/money";
import { Compass, Layers, ScanSearch, ShieldCheck } from "lucide-react";

type StageMode = "compare" | "scan" | "cad";

export function HeroInteractiveStage() {
  const [mode, setMode] = useState<StageMode>("compare");
  const tiltWrapRef = useRef<HTMLDivElement>(null);
  const scanOverlayRef = useRef<HTMLDivElement>(null);

  // Smooth GSAP 3D pointer tilt on desktop
  useEffect(() => {
    const el = tiltWrapRef.current;
    if (!el) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const rx = gsap.quickTo(el, "rotationX", { duration: 0.5, ease: "power3.out" });
    const ry = gsap.quickTo(el, "rotationY", { duration: 0.5, ease: "power3.out" });

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const rect = el.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      rx(-ny * 3.2);
      ry(nx * 3.6);
    };

    const onLeave = () => {
      rx(0);
      ry(0);
    };

    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  // Anime.js callout stagger when entering AI Polygon Scan view
  useEffect(() => {
    if (mode !== "scan" || !scanOverlayRef.current) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const chips = scanOverlayRef.current.querySelectorAll(".scan-chip");
    const anim = animate(chips, {
      opacity: [0, 1],
      translateY: [8, 0],
      scale: [0.95, 1],
      duration: 420,
      delay: stagger(90),
      ease: "outCubic",
    });

    return () => {
      anim.revert();
    };
  }, [mode]);

  return (
    <div style={{ perspective: "1400px" }} className="w-full">
      <div
        ref={tiltWrapRef}
        className="rounded-2xl border border-border bg-card/95 backdrop-blur-xl shadow-2xl overflow-hidden will-change-transform"
      >
        {/* Top Studio Window Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-border bg-secondary/45 dark:bg-[#14161c]">
          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1.5" aria-hidden>
              <span className="h-2.5 w-2.5 rounded-full bg-stone-400/50" />
              <span className="h-2.5 w-2.5 rounded-full bg-stone-400/50" />
              <span className="h-2.5 w-2.5 rounded-full bg-stone-400/50" />
            </div>
            <span className="text-xs font-mono text-muted-foreground hidden sm:inline">
              sample-residence-facade · 2-storey elevation
            </span>
          </div>

          {/* 3-Mode Interactive Switcher */}
          <div
            className="inline-flex items-center rounded-lg border border-border bg-background/80 p-0.5 gap-0.5"
            role="tablist"
            aria-label="Preview visualization mode"
          >
            {[
              { id: "compare" as const, label: "Before / After", icon: Layers },
              { id: "scan" as const, label: "AI Polygon Scan", icon: ScanSearch },
              { id: "cad" as const, label: "CAD Elevation", icon: Compass },
            ].map((tab) => {
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setMode(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <tab.icon className="h-3.5 w-3.5" aria-hidden />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Viewport Canvas */}
        <div className="p-2.5 sm:p-3 bg-card">
          {mode === "compare" && (
            <BeforeAfterSlider
              beforeSrc="/demo/before.jpg"
              afterSrc="/demo/after.png"
              beforeLabel="Original House"
              afterLabel="Terracotta & Sage Concept"
              className="aspect-[16/9] sm:aspect-[16/8.6]"
              rounded="rounded-xl"
            />
          )}

          {mode === "scan" && (
            <div
              ref={scanOverlayRef}
              className="relative aspect-[16/9] sm:aspect-[16/8.6] rounded-xl overflow-hidden bg-stone-950 border border-stone-800"
            >
              <img
                src="/gallery/verify-06-regions.png"
                alt="AI segmented architectural regions overlaid on house facade"
                className="w-full h-full object-cover object-top"
              />
              {/* Smooth top-to-bottom laser scanner sweep */}
              <div
                className="animate-scan-beam absolute left-0 right-0 h-0.5 bg-[#e08b52] shadow-[0_0_16px_3px_rgba(224,139,82,0.75)] pointer-events-none"
                aria-hidden
              />
              {/* Polygon Telemetry Callout Chips */}
              <div className="scan-chip absolute left-3 top-3 rounded-lg bg-stone-950/85 border border-white/15 px-3 py-1.5 text-xs text-white backdrop-blur-md">
                <span className="font-mono text-[#e08b52] mr-1.5">W1</span> Upper Facade Wall · 420 sq ft
              </div>
              <div className="scan-chip absolute right-3 top-3 rounded-lg bg-stone-950/85 border border-emerald-400/35 px-3 py-1.5 text-xs text-emerald-300 backdrop-blur-md">
                3 Window Openings Protected
              </div>
              <div className="scan-chip absolute left-3 bottom-3 rounded-lg bg-stone-950/85 border border-white/15 px-3 py-1.5 text-xs text-stone-200 backdrop-blur-md">
                <span className="font-mono text-[#e08b52] mr-1.5">R1</span> Cantilever Glass Balcony · 24 Rft
              </div>
            </div>
          )}

          {mode === "cad" && (
            <div className="relative aspect-[16/9] sm:aspect-[16/8.6] rounded-xl bg-[#0e1014] text-[#e08b52] border border-stone-800 flex items-center justify-center p-4 sm:p-8 overflow-hidden">
              <ArchitecturalBlueprintSvg className="w-full h-full max-w-[520px]" />
              <div className="absolute left-3.5 top-3.5 rounded-lg bg-stone-950/90 border border-stone-700 px-3 py-1 text-xs font-mono text-stone-200">
                Reference Datum: Main Door 7&apos; 0&quot; × 3&apos; 6&quot;
              </div>
            </div>
          )}
        </div>

        {/* Bottom Architectural Takeoff Bar */}
        <div className="px-4 py-3 border-t border-border bg-secondary/35 dark:bg-[#0e1014] grid grid-cols-2 sm:grid-cols-4 gap-3 text-left">
          <div>
            <span className="text-[11px] text-muted-foreground block">Mapped Exterior</span>
            <span className="text-sm font-mono font-semibold text-foreground">
              <AnimeCounter value={680} duration={700} /> sq ft
            </span>
          </div>
          <div>
            <span className="text-[11px] text-muted-foreground block">Openings Deducted</span>
            <span className="text-sm font-mono font-semibold text-foreground">
              <AnimeCounter value={3} duration={600} /> Protected Zones
            </span>
          </div>
          <div>
            <span className="text-[11px] text-muted-foreground block">Structure Lock</span>
            <span className="text-sm font-medium text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
              Roof &amp; Windows Preserved
            </span>
          </div>
          <div className="sm:text-right">
            <span className="text-[11px] text-muted-foreground block">Concept Estimate</span>
            <span className="text-sm font-mono font-semibold text-primary">
              <AnimeCounter value={142000} duration={800} formatter={formatINR} />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
