"use client";

// ArchitecturalBlueprintSvg — precision vector house elevation drafted in real time via animejs.
// Draws exterior geometry (gable roof, balcony cantilever, structural columns, dimension ticks)
// with SVG stroke path choreography. Used as authentic architectural motif on Hero & Dashboard empty state.

import { useEffect, useRef } from "react";
import { createTimeline, stagger, svg } from "animejs";

export function ArchitecturalBlueprintSvg({
  className = "",
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  const rootRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const drawPaths = root.querySelectorAll<SVGGeometryElement>(".bp-stroke");
    const nodes = root.querySelectorAll<SVGElement>(".bp-node");
    const dimText = root.querySelectorAll<SVGElement>(".bp-dim");

    if (prefersReduced) {
      drawPaths.forEach((p) => {
        p.style.opacity = "1";
      });
      nodes.forEach((n) => {
        n.style.opacity = "1";
      });
      dimText.forEach((d) => {
        d.style.opacity = "1";
      });
      return;
    }

    let cancelled = false;
    let tl: ReturnType<typeof createTimeline> | null = null;

    const run = () => {
      if (cancelled || !rootRef.current) return;
      const drawables = svg.createDrawable(drawPaths);
      tl = createTimeline({
        defaults: { ease: "outCubic" },
      });

      tl.add(drawables, {
        draw: ["0 0", "0 1"],
        duration: 950,
        delay: stagger(75),
      })
        .add(
          nodes,
          {
            scale: [0, 1],
            opacity: [0, 1],
            duration: 380,
            delay: stagger(45),
            ease: "outBack(1.6)",
          },
          "-=420"
        )
        .add(
          dimText,
          {
            opacity: [0, 0.85],
            translateY: [4, 0],
            duration: 420,
            delay: stagger(60),
          },
          "-=300"
        );
    };

    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          run();
          io.disconnect();
        }
      },
      { threshold: 0.2 }
    );
    io.observe(root);

    return () => {
      cancelled = true;
      io.disconnect();
      tl?.revert();
    };
  }, []);

  return (
    <svg
      ref={rootRef}
      viewBox={compact ? "0 0 360 210" : "0 0 420 240"}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden
    >
      {/* Subtle coordinate baseline & dimension extension lines */}
      <line
        x1="28"
        y1="192"
        x2={compact ? 332 : 392}
        y2="192"
        stroke="currentColor"
        strokeOpacity="0.28"
        strokeWidth="1"
        strokeDasharray="4 4"
        className="bp-stroke"
      />
      <line
        x1="54"
        y1="208"
        x2={compact ? 306 : 366}
        y2="208"
        stroke="currentColor"
        strokeOpacity="0.45"
        strokeWidth="1"
        className="bp-stroke"
      />

      {/* Main two-storey house elevation silhouette */}
      <path
        d="M66 192 V94 L182 40 L298 94 V192"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="bp-stroke"
      />
      {/* Upper parapet / modern cantilever wing */}
      <path
        d="M206 72 H316 V136 H224"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="bp-stroke"
      />
      {/* Balcony glass railing */}
      <rect
        x="212"
        y="112"
        width="92"
        height="24"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeOpacity="0.85"
        className="bp-stroke"
      />
      {/* Vertical mullions / fluted louvers */}
      <line x1="235" y1="112" x2="235" y2="136" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1" className="bp-stroke" />
      <line x1="258" y1="112" x2="258" y2="136" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1" className="bp-stroke" />
      <line x1="281" y1="112" x2="281" y2="136" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1" className="bp-stroke" />

      {/* Ground floor slab division & pillar */}
      <line x1="66" y1="136" x2="298" y2="136" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.7" className="bp-stroke" />
      <rect x="86" y="102" width="44" height="24" rx="1.5" stroke="currentColor" strokeWidth="1.2" className="bp-stroke" />
      <rect x="148" y="102" width="44" height="24" rx="1.5" stroke="currentColor" strokeWidth="1.2" className="bp-stroke" />

      {/* Ground floor door & entrance pillar */}
      <rect x="92" y="148" width="38" height="44" rx="1.5" stroke="currentColor" strokeWidth="1.3" className="bp-stroke" />
      <rect x="148" y="148" width="66" height="30" rx="1.5" stroke="currentColor" strokeWidth="1.2" className="bp-stroke" />
      <rect x="242" y="136" width="22" height="56" stroke="currentColor" strokeWidth="1.3" className="bp-stroke" />

      {/* CAD Vertex nodes */}
      {[
        [182, 40],
        [66, 94],
        [298, 94],
        [316, 72],
        [316, 136],
        [66, 192],
        [298, 192],
      ].map(([cx, cy], idx) => (
        <circle
          key={idx}
          cx={cx}
          cy={cy}
          r="3.2"
          fill="currentColor"
          style={{ transformOrigin: `${cx}px ${cy}px`, transformBox: "view-box" }}
          className="bp-node opacity-0"
        />
      ))}

      {/* Crisp engineering scale labels */}
      <text
        x="182"
        y="222"
        textAnchor="middle"
        fill="currentColor"
        fontSize="10"
        fontFamily="monospace"
        className="bp-dim opacity-0"
      >
        34&apos; 6&quot; ELEVATION SPAN
      </text>
      {!compact && (
        <text
          x="336"
          y="108"
          fill="currentColor"
          fontSize="9.5"
          fontFamily="monospace"
          className="bp-dim opacity-0"
        >
          +10&apos; 6&quot; SLAB
        </text>
      )}
    </svg>
  );
}
