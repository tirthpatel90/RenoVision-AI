"use client";

// SpotlightBentoCard — startup bento tile with high-contrast pointer spotlight across Light and Dark modes.

import { useRef } from "react";
import gsap from "gsap";
import { useTheme } from "next-themes";

export function SpotlightBentoCard({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const spotRef = useRef<HTMLDivElement>(null);
  const { resolvedTheme } = useTheme();

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const card = cardRef.current;
    const spot = spotRef.current;
    if (!card || !spot) return;

    const rect = card.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const isDark = resolvedTheme === "dark";

    gsap.to(spot, {
      opacity: 1,
      duration: 0.22,
      ease: "power2.out",
    });
    spot.style.background = isDark
      ? `radial-gradient(420px circle at ${x}px ${y}px, rgba(224, 139, 82, 0.18), transparent 72%)`
      : `radial-gradient(420px circle at ${x}px ${y}px, rgba(196, 101, 43, 0.22), rgba(196, 101, 43, 0.06) 42%, transparent 72%)`;
  };

  const onLeave = () => {
    if (!spotRef.current) return;
    gsap.to(spotRef.current, {
      opacity: 0,
      duration: 0.35,
      ease: "power2.out",
    });
  };

  return (
    <div
      ref={cardRef}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      className={`relative rounded-2xl border border-border bg-card overflow-hidden transition-[border-color,box-shadow] duration-200 hover:border-primary/50 hover:shadow-md ${className}`}
    >
      <div
        ref={spotRef}
        className="pointer-events-none absolute inset-0 opacity-0"
        aria-hidden
      />
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}
