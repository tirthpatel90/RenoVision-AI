"use client";

// BeforeAfterSlider — draggable comparison slider with smooth auto-scan intro & interactive motion.

import { useCallback, useEffect, useRef, useState } from "react";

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
  const containerRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const userInteracted = useRef(false);

  // Subtle auto-peek animation on first mount to invite interaction
  useEffect(() => {
    let frame: number;
    let start: number | null = null;
    const duration = 2400; // 2.4s gentle scan

    const animate = (timestamp: number) => {
      if (userInteracted.current) return;
      if (!start) start = timestamp;
      const elapsed = timestamp - start;
      const progress = Math.min(elapsed / duration, 1);
      // Gentle sine sweep: 50% -> 68% -> 38% -> 50%
      const offset = Math.sin(progress * Math.PI * 2) * 16;
      setPos(50 + offset);

      if (progress < 1) {
        frame = requestAnimationFrame(animate);
      }
    };

    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, []);

  const updateFromClientX = useCallback((clientX: number) => {
    userInteracted.current = true;
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setPos(Math.min(96, Math.max(4, pct)));
  }, []);

  const onPointerDown = (e: React.PointerEvent) => {
    userInteracted.current = true;
    dragging.current = true;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    updateFromClientX(e.clientX);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (dragging.current) updateFromClientX(e.clientX);
  };
  const onPointerUp = () => {
    dragging.current = false;
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    userInteracted.current = true;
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
      className={`group relative overflow-hidden select-none touch-none cursor-ew-resize transition-all duration-300 hover:shadow-2xl ${rounded} ${className}`}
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
      {/* after (bottom layer) */}
      <img
        src={afterSrc}
        alt={afterAlt}
        className="block w-full h-full object-cover pointer-events-none transition-transform duration-700 group-hover:scale-[1.01]"
        draggable={false}
      />
      {/* before (clipped via clip-path) */}
      <img
        src={beforeSrc}
        alt={beforeAlt}
        className="absolute inset-0 h-full w-full object-cover pointer-events-none transition-transform duration-700 group-hover:scale-[1.01]"
        style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}
        draggable={false}
      />

      {/* Floating Glass Badges */}
      <div className="absolute left-3.5 top-3.5 rounded-full bg-stone-950/70 border border-white/10 px-3 py-1 text-xs font-medium text-white backdrop-blur-md shadow-lg pointer-events-none flex items-center gap-1.5">
        <span className="h-1.5 w-1.5 rounded-full bg-stone-400" />
        {beforeLabel}
      </div>
      <div className="absolute right-3.5 top-3.5 rounded-full bg-primary/85 border border-primary/20 px-3 py-1 text-xs font-medium text-primary-foreground backdrop-blur-md shadow-lg pointer-events-none flex items-center gap-1.5">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
        {afterLabel}
      </div>

      {/* Divider & Grabber Handle */}
      <div
        className="absolute top-0 bottom-0 pointer-events-none"
        style={{ left: `${pos}%`, transform: "translateX(-50%)" }}
        aria-hidden
      >
        {/* Glowing laser line */}
        <div className="absolute top-0 bottom-0 w-[2px] bg-white shadow-[0_0_12px_rgba(255,255,255,0.8),0_0_4px_rgba(0,0,0,0.5)]" />

        {/* Tactile Handle with arrows */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-10 w-10 rounded-full bg-white/95 backdrop-blur-md shadow-2xl border border-stone-200/50 flex items-center justify-center transition-transform duration-200 group-hover:scale-110">
          <svg width="18" height="18" viewBox="0 0 16 16" fill="none" className="text-stone-800">
            <path d="M5.5 3.5 2 8l3.5 4.5M10.5 3.5 14 8l-3.5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      </div>
    </div>
  );
}

