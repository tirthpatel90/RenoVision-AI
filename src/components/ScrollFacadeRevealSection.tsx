"use client";

// ScrollFacadeRevealSection — sticky scroll-scrubbed architectural reveal.
// Uses GSAP ScrollTrigger to sweep a copper laser plane across the facade as you scroll,
// wiping live from raw house elevation (grayscale + CAD blueprint framing) to rendered concept,
// while synchronized telemetry badges pop in at milestone scroll depths.

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Layers, Ruler, CheckCircle2, Sparkles } from "lucide-react";

gsap.registerPlugin(ScrollTrigger);

export function ScrollFacadeRevealSection() {
  const trackRef = useRef<HTMLDivElement>(null);
  const clipLayerRef = useRef<HTMLDivElement>(null);
  const beamRef = useRef<HTMLDivElement>(null);
  const leftMetaRef = useRef<HTMLDivElement>(null);
  const rightMetaRef = useRef<HTMLDivElement>(null);
  const [wipePct, setWipePct] = useState(18);
  const [mobileShowAfter, setMobileShowAfter] = useState(true);

  useEffect(() => {
    const track = trackRef.current;
    const clipLayer = clipLayerRef.current;
    const beam = beamRef.current;
    if (!track || !clipLayer || !beam) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      clipLayer.style.clipPath = "inset(0 0% 0 0)";
      beam.style.left = "100%";
      setWipePct(100);
      return;
    }

    const mm = gsap.matchMedia();
    const ctx = gsap.context(() => {
      mm.add("(min-width: 1024px)", () => {
        // Set initial wipe frame before scrub starts
        gsap.set(clipLayer, { clipPath: "inset(0 84% 0 0)" });
        gsap.set(beam, { left: "16%" });

        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: track,
            start: "top 15%",
            end: "bottom 85%",
            scrub: 0.35,
            onUpdate: (self) => {
              const pct = Math.round(16 + self.progress * 84);
              setWipePct(pct);
            },
          },
        });

        tl.to(clipLayer, { clipPath: "inset(0 0% 0 0)", ease: "none" }, 0)
          .to(beam, { left: "100%", ease: "none" }, 0);

        if (leftMetaRef.current) {
          tl.fromTo(
            leftMetaRef.current,
            { y: 18, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.25, ease: "power2.out" },
            0.18
          );
        }
        if (rightMetaRef.current) {
          tl.fromTo(
            rightMetaRef.current,
            { y: 18, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.25, ease: "power2.out" },
            0.55
          );
        }
      });
    }, track);

    return () => {
      mm.revert();
      ctx.revert();
    };
  }, []);

  return (
    <section className="relative py-16 lg:py-0 border-b border-border/60 bg-secondary/25">
      {/* Desktop Sticky Scroll Track */}
      <div ref={trackRef} className="lg:min-h-[165vh] relative">
        <div className="lg:sticky lg:top-20 lg:h-[calc(100vh-5rem)] flex flex-col justify-center mx-auto max-w-6xl px-4 sm:px-6 py-4">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
            <div>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-foreground">
                Scroll to sweep from existing elevation to new finishes
              </h2>
              <p className="mt-2 text-sm sm:text-base text-muted-foreground max-w-xl">
                Notice how every structural edge, window sill, and overhang aligns pixel-for-pixel across the transformation plane.
              </p>
            </div>

            <div className="hidden lg:flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-2 text-xs font-mono shrink-0">
              <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden />
              <span className="text-muted-foreground">Render sweep</span>
              <span className="font-semibold text-foreground tabular-nums">{wipePct}%</span>
            </div>

            {/* Mobile Toggle */}
            <div className="flex lg:hidden items-center gap-2">
              <button
                type="button"
                onClick={() => setMobileShowAfter((v) => !v)}
                className="rounded-lg border border-border bg-card px-3.5 py-2 text-xs font-medium text-foreground"
              >
                {mobileShowAfter ? "Showing: Renovated Concept (tap to compare)" : "Showing: Original Elevation (tap to transform)"}
              </button>
            </div>
          </div>

          {/* Interactive Curtain Stage */}
          <div className="relative rounded-2xl border border-border bg-[#0b0c0f] shadow-2xl overflow-hidden aspect-[16/9] max-h-[68vh] w-full">
            {/* Layer 1: Original Monochrome Blueprint-Tinted Facade */}
            <img
              src="/demo/before.jpg"
              alt="Original house facade before exterior renovation"
              className="w-full h-full object-cover grayscale contrast-110 brightness-90"
            />

            {/* Layer 2: Scrubbed Photorealistic AI Concept Wipe */}
            <div
              ref={clipLayerRef}
              className="hidden lg:block absolute inset-0"
              style={{ clipPath: "inset(0 84% 0 0)" }}
            >
              <img
                src="/demo/after.png"
                alt="Renovated residence with terracotta stone cladding and sage plaster"
                className="w-full h-full object-cover"
              />
            </div>

            {/* Mobile Layer 2 */}
            <div
              className={`lg:hidden absolute inset-0 transition-opacity duration-500 ${
                mobileShowAfter ? "opacity-100" : "opacity-0 pointer-events-none"
              }`}
            >
              <img
                src="/demo/after.png"
                alt="Renovated residence concept"
                className="w-full h-full object-cover"
              />
            </div>

            {/* Desktop Laser Wipe Divider Line */}
            <div
              ref={beamRef}
              className="hidden lg:block absolute top-0 bottom-0 w-[2px] bg-[#e08b52] shadow-[0_0_22px_3px_rgba(224,139,82,0.85)] pointer-events-none z-20"
              style={{ left: "16%" }}
              aria-hidden
            >
              <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-9 w-9 rounded-full bg-[#e08b52] text-[#08090b] flex items-center justify-center shadow-lg font-mono text-[10px] font-bold">
                CAD
              </div>
            </div>

            {/* Scroll-Activated Synchronized Spec Callouts */}
            <div
              ref={leftMetaRef}
              className="hidden lg:flex absolute left-4 bottom-4 z-30 items-center gap-2.5 rounded-xl border border-white/15 bg-stone-950/85 backdrop-blur-md px-4 py-2.5 text-xs text-white"
            >
              <Ruler className="h-4 w-4 text-[#e08b52]" aria-hidden />
              <div>
                <span className="font-semibold block">Roofline &amp; Windows Locked</span>
                <span className="text-[11px] text-stone-300">Zero geometry distortion across transformation</span>
              </div>
            </div>

            <div
              ref={rightMetaRef}
              className="hidden lg:flex absolute right-4 bottom-4 z-30 items-center gap-2.5 rounded-xl border border-emerald-400/30 bg-stone-950/85 backdrop-blur-md px-4 py-2.5 text-xs text-white"
            >
              <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden />
              <div>
                <span className="font-semibold block">Terracotta + Olive Emulsion</span>
                <span className="text-[11px] font-mono text-emerald-300 tabular-nums">
                  680 sq ft mapped · Est. ₹1,42,000
                </span>
              </div>
            </div>

            {/* Corner Tag */}
            <div className="absolute left-4 top-4 z-30 inline-flex items-center gap-1.5 rounded-full bg-stone-950/80 border border-white/15 px-3 py-1 text-[11px] font-medium text-stone-200 backdrop-blur-md">
              <Layers className="h-3 w-3 text-[#e08b52]" aria-hidden />
              <span>Original vs Renovated Sweep</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
