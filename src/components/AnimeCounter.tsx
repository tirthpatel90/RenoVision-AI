"use client";

// AnimeCounter — fluid numeric tweening powered by animejs v4.
// Smoothly counts up metrics from 0 on scroll view or interpolates between
// changing values (for sliders/calculators/dashboards) using tabular numerals.

import { useEffect, useRef, useState } from "react";
import { animate } from "animejs";

export function AnimeCounter({
  value,
  from = 0,
  duration = 750,
  decimals = 0,
  formatter,
  triggerOnView = false,
  className = "",
}: {
  value: number;
  from?: number;
  duration?: number;
  decimals?: number;
  formatter?: (n: number) => string;
  triggerOnView?: boolean;
  className?: string;
}) {
  const spanRef = useRef<HTMLSpanElement>(null);
  const currentValRef = useRef<number>(triggerOnView ? from : value);
  const [hasEntered, setHasEntered] = useState(!triggerOnView);
  const [display, setDisplay] = useState<string>(() => {
    const initial = triggerOnView ? from : value;
    const rounded = Number(initial.toFixed(decimals));
    return formatter ? formatter(rounded) : rounded.toLocaleString("en-IN");
  });

  // Optional viewport observer for scroll-triggered stat reveals
  useEffect(() => {
    if (!triggerOnView || hasEntered) return;
    const el = spanRef.current;
    if (!el) return;

    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setHasEntered(true);
          io.disconnect();
        }
      },
      { threshold: 0.25 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [triggerOnView, hasEntered]);

  useEffect(() => {
    if (!hasEntered) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      currentValRef.current = value;
      const rounded = Number(value.toFixed(decimals));
      setDisplay(formatter ? formatter(rounded) : rounded.toLocaleString("en-IN"));
      return;
    }

    const proxy = { val: currentValRef.current };
    const anim = animate(proxy, {
      val: value,
      duration,
      ease: "outExpo",
      onUpdate: () => {
        currentValRef.current = proxy.val;
        const factor = Math.pow(10, decimals);
        const rounded = Math.round(proxy.val * factor) / factor;
        setDisplay(
          formatter
            ? formatter(rounded)
            : rounded.toLocaleString("en-IN", {
                minimumFractionDigits: decimals,
                maximumFractionDigits: decimals,
              })
        );
      },
    });

    return () => {
      anim.revert();
    };
  }, [value, hasEntered, duration, decimals, formatter]);

  return (
    <span ref={spanRef} className={`tabular-nums ${className}`}>
      {display}
    </span>
  );
}
