"use client";

// KineticMaterialRibbon — seamless horizontal architectural material ticker.
// Modulates velocity subtly from vertical scroll speed using GSAP quickTo.

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Layers } from "lucide-react";

gsap.registerPlugin(ScrollTrigger);

const CATALOG_STRIP = [
  { name: "Weatherproof Silicone Emulsion", category: "Paint", formula: "75 sq ft / L · 2 coats" },
  { name: "Split-Face Natural Quartzite", category: "Stone Cladding", formula: "+10% edge wastage" },
  { name: "12mm Toughened Structural Glass", category: "Glass Railing", formula: "Running ft · SS304 shoe" },
  { name: "Vitrified Exterior Elevation Tile", category: "Tiles", formula: "Box count · adhesive" },
  { name: "WPC Fluted Architectural Louvers", category: "Panels", formula: "Linear trim · hidden clip" },
  { name: "Honed Granite Drip Coping", category: "Parapet", formula: "Perimeter Rft · throat" },
  { name: "Textured Heritage Lime Stucco", category: "Texture", formula: "Primer + mineral trowel" },
];

export function KineticMaterialRibbon() {
  const trackRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const track = trackRef.current;
    const wrap = wrapRef.current;
    if (!track || !wrap) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const ctx = gsap.context(() => {
      const tween = gsap.to(track, {
        xPercent: -50,
        repeat: -1,
        duration: 38,
        ease: "none",
      });

      const scaleTo = gsap.quickTo(tween, "timeScale", { duration: 0.45, ease: "power2.out" });
      const skewTo = gsap.quickTo(track, "skewX", { duration: 0.35, ease: "power2.out" });

      ScrollTrigger.create({
        trigger: wrap,
        start: "top bottom",
        end: "bottom top",
        onUpdate: (self) => {
          const velocity = self.getVelocity();
          const velocityBoost = Math.min(2.8, 1 + Math.abs(velocity) / 750);
          const skewAngle = gsap.utils.clamp(-5.5, 5.5, velocity / 360);
          scaleTo(velocityBoost);
          skewTo(skewAngle);
          clearTimeout((wrap as unknown as { _resetTimer?: ReturnType<typeof setTimeout> })._resetTimer);
          (wrap as unknown as { _resetTimer?: ReturnType<typeof setTimeout> })._resetTimer = setTimeout(() => {
            scaleTo(1);
            skewTo(0);
          }, 160);
        },
      });
    }, wrap);

    return () => ctx.revert();
  }, []);

  const items = [...CATALOG_STRIP, ...CATALOG_STRIP];

  return (
    <div
      ref={wrapRef}
      className="border-y border-border/70 bg-card/65 dark:bg-card/45 backdrop-blur-sm py-3.5 overflow-hidden select-none"
      aria-label="Exterior finish categories supported"
    >
      <div ref={trackRef} className="flex w-max items-center gap-4 will-change-transform">
        {items.map((item, idx) => (
          <div
            key={`${item.name}-${idx}`}
            className="inline-flex items-center gap-3 rounded-xl border border-border/80 bg-background/85 px-4 py-2 shrink-0"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 text-primary">
              <Layers className="h-3.5 w-3.5" aria-hidden />
            </span>
            <div className="flex items-baseline gap-2.5">
              <span className="text-xs font-semibold text-foreground whitespace-nowrap">{item.name}</span>
              <span className="text-[11px] font-mono text-muted-foreground whitespace-nowrap">
                {item.formula}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
