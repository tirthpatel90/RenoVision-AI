"use client";

// BeforeAfterSlider — draggable exterior facade comparison slider.
// Auto-peek sweep powered by animejs v4 on first viewport entry; cancels cleanly on user interaction.

import { useCallback, useEffect, useRef, useState } from "react";
import { animate } from "animejs";

export function BeforeAfterSlider({
  beforeSrc,
  afterSrc,
  beforeLabel = "Before",
  afterLabel = "After",
  beforeAlt = "Original house",
  afterAlt = "Renovated house",
  className = "",
  rounded = "rounded-xl",
}: {
  beforeSrc: string;
  afterSrc: string;
  beforeLabel?: string;
  afterLabel?: string;
  beforeAlt?: string;
  afterAlt?: string;
  className?: string;
  rounded?: string;
}) {
  const [pos, setPos] = useState(50);
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const userInteracted = useRef(false);
  const peekAnimRef = useRef<ReturnType<typeof animate> | null>(null);

  // Subtle auto-peek sweep on initial mount via animejs to invite tactile comparison
  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const proxy = { pos: 50 };
    const anim = animate(proxy, {
      keyframes: [
        { pos: 66, duration: 700, ease: "inOutSine" },
        { pos: 34, duration: 950, ease: "inOutSine" },
        { pos: 50, duration: 650, ease: "outCubic" },
      ],
      delay: 350,
      onUpdate: () => {
        if (!userInteracted.current) {
          setPos(proxy.pos);
        }
      },
    });
    peekAnimRef.current = anim;

    return () => {
      anim.revert();
      peekAnimRef.current = null;
    };
  }, []);

  const stopAutoPeek = useCallback(() => {
    if (!userInteracted.current) {
      userInteracted.current = true;
      peekAnimRef.current?.pause();
    }
  }, []);

  const updateFromClientX = useCallback(
    (clientX: number) => {
      stopAutoPeek();
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const pct = ((clientX - rect.left) / rect.width) * 100;
      setPos(Math.min(96, Math.max(4, pct)));
    },
    [stopAutoPeek]
  );

  const onPointerDown = (e: React.PointerEvent) => {
    dragging.current = true;
    setIsDragging(true);
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    updateFromClientX(e.clientX);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (dragging.current) updateFromClientX(e.clientX);
  };

  const onPointerUp = () => {
    dragging.current = false;
    setIsDragging(false);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    stopAutoPeek();
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      setPos((p) => Math.max(4, p - 4));
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      setPos((p) => Math.min(96, p + 4));
    }
  };

  return (
    <div
      ref={containerRef}
      className={`group relative overflow-hidden select-none touch-none cursor-ew-resize transition-shadow duration-300 hover:shadow-2xl ${rounded} ${className}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      role="slider"
      aria-label="Before and after comparison slider"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pos)}
      tabIndex={0}
      onKeyDown={onKeyDown}
    >
      {/* After (bottom layer) */}
      <img
        src={afterSrc}
        alt={afterAlt}
        className="block w-full h-full object-cover pointer-events-none"
        draggable={false}
      />
      {/* Before (clipped via clip-path) */}
      <img
        src={beforeSrc}
        alt={beforeAlt}
        className="absolute inset-0 h-full w-full object-cover pointer-events-none"
        style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}
        draggable={false}
      />

      {/* Top Labels */}
      <div className="absolute left-3.5 top-3.5 rounded-full bg-stone-950/80 border border-white/15 px-3 py-1 text-xs font-medium text-white backdrop-blur-md shadow-md pointer-events-none flex items-center gap-1.5">
        <span className="h-1.5 w-1.5 rounded-full bg-stone-400" />
        {beforeLabel}
      </div>
      <div className="absolute right-3.5 top-3.5 rounded-full bg-stone-950/80 border border-[#c98a58]/40 px-3 py-1 text-xs font-medium text-white backdrop-blur-md shadow-md pointer-events-none flex items-center gap-1.5">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
        {afterLabel}
      </div>

      {/* Hairline Divider & Grabber Handle */}
      <div
        className="absolute top-0 bottom-0 pointer-events-none"
        style={{ left: `${pos}%`, transform: "translateX(-50%)" }}
        aria-hidden
      >
        <div className="absolute top-0 bottom-0 w-[2px] bg-white shadow-[0_0_10px_rgba(0,0,0,0.65)]" />

        <div
          className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-10 w-10 rounded-full bg-white/95 backdrop-blur-md shadow-xl border border-stone-200 flex items-center justify-center transition-transform duration-200 ${
            isDragging ? "scale-110 ring-4 ring-[#c98a58]/35" : "group-hover:scale-105"
          }`}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="text-stone-800">
            <path
              d="M5.5 3.5 2 8l3.5 4.5M10.5 3.5 14 8l-3.5 4.5"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        {/* Live split readout while dragging */}
        {isDragging && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-md bg-stone-950/85 border border-white/15 px-2 py-0.5 text-[10px] font-mono tabular-nums text-white whitespace-nowrap shadow">
            {Math.round(pos)}% / {Math.round(100 - pos)}%
          </div>
        )}
      </div>
    </div>
  );
}
