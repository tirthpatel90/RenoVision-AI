"use client";

// VantaBackdrop — SSR-safe, theme-aware WebGL shader/mesh backdrop wrapper.
// Supports "waves" (faceted 3D architectural surfaces), "net" (wireframe nodes),
// "fog" (obsidian copper atmosphere), and "dots" (elevation datum points).

import { useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";

export type VantaVariant = "waves" | "net" | "fog" | "dots";

interface VantaInstance {
  destroy?: () => void;
  resize?: () => void;
}

function supportsWebGL(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl") || canvas.getContext("experimental-webgl"))
    );
  } catch {
    return false;
  }
}

export function VantaBackdrop({
  variant,
  className = "",
  forceDark = false,
}: {
  variant: VantaVariant;
  className?: string;
  forceDark?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const effectRef = useRef<VantaInstance | null>(null);
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = forceDark || resolvedTheme === "dark";

  useEffect(() => {
    if (!mounted) return;
    const el = containerRef.current;
    if (!el) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced || !supportsWebGL()) return;

    let cancelled = false;

    const mountEffect = async () => {
      try {
        const THREE = await import("three");
        if (cancelled || !containerRef.current) return;

        (window as unknown as { THREE: typeof THREE }).THREE = THREE;

        type VantaFactory = (opts: Record<string, unknown>) => VantaInstance;
        const resolveFactory = (
          mod: unknown,
          globalKey: "WAVES" | "NET" | "FOG" | "DOTS"
        ): VantaFactory | null => {
          const obj = mod as { default?: unknown } | null;
          if (typeof obj?.default === "function") return obj.default as VantaFactory;
          const nested = obj?.default as { default?: unknown } | null;
          if (typeof nested?.default === "function") return nested.default as VantaFactory;
          const winVanta = (window as unknown as { VANTA?: Record<string, unknown> }).VANTA;
          if (typeof winVanta?.[globalKey] === "function") return winVanta[globalKey] as VantaFactory;
          return null;
        };

        let effectFactory: VantaFactory | null = null;
        if (variant === "waves") {
          const mod = await import("vanta/dist/vanta.waves.min");
          effectFactory = resolveFactory(mod, "WAVES");
        } else if (variant === "net") {
          const mod = await import("vanta/dist/vanta.net.min");
          effectFactory = resolveFactory(mod, "NET");
        } else if (variant === "fog") {
          const mod = await import("vanta/dist/vanta.fog.min");
          effectFactory = resolveFactory(mod, "FOG");
        } else {
          const mod = await import("vanta/dist/vanta.dots.min");
          effectFactory = resolveFactory(mod, "DOTS");
        }

        if (cancelled || !containerRef.current || typeof effectFactory !== "function") return;

        if (effectRef.current) {
          effectRef.current.destroy?.();
          effectRef.current = null;
        }

        const baseOpts: Record<string, unknown> = {
          el: containerRef.current,
          THREE,
          mouseControls: true,
          touchControls: true,
          gyroControls: false,
          minHeight: 200,
          minWidth: 200,
          scale: 1,
          scaleMobile: 1.5,
        };

        if (variant === "waves") {
          Object.assign(
            baseOpts,
            isDark
              ? {
                  color: 0x1c1714,
                  shininess: 32,
                  waveHeight: 21,
                  waveSpeed: 0.92,
                  zoom: 0.85,
                }
              : {
                  color: 0xb98d6b,
                  shininess: 38,
                  waveHeight: 22,
                  waveSpeed: 0.95,
                  zoom: 0.85,
                }
          );
        } else if (variant === "net") {
          Object.assign(
            baseOpts,
            isDark
              ? {
                  backgroundColor: 0x0b0c0f,
                  color: 0xe08b52,
                  points: 11,
                  maxDistance: 22,
                  spacing: 17,
                  showDots: true,
                }
              : {
                  backgroundColor: 0xf4f0e8,
                  color: 0xa14d1c,
                  points: 12,
                  maxDistance: 22,
                  spacing: 16,
                  showDots: true,
                }
          );
        } else if (variant === "fog") {
          Object.assign(baseOpts, {
            highlightColor: 0xe08b52,
            midtoneColor: 0x7a4724,
            lowlightColor: 0x191410,
            baseColor: 0x08090b,
            blurFactor: 0.65,
            speed: 0.95,
            zoom: 1.05,
          });
        } else if (variant === "dots") {
          Object.assign(
            baseOpts,
            isDark
              ? {
                  backgroundColor: 0x0e1014,
                  color: 0xe08b52,
                  color2: 0x6f4a31,
                  size: 3.4,
                  spacing: 29,
                  showLines: false,
                }
              : {
                  backgroundColor: 0xf1ece2,
                  color: 0xb0531e,
                  color2: 0x5c3c28,
                  size: 4.0,
                  spacing: 28,
                  showLines: false,
                }
          );
        }

        effectRef.current = effectFactory(baseOpts);
      } catch {
        // Fallback surface stays active cleanly
      }
    };

    mountEffect();

    const ro = new ResizeObserver(() => {
      effectRef.current?.resize?.();
    });
    ro.observe(el);

    return () => {
      cancelled = true;
      ro.disconnect();
      if (effectRef.current) {
        try {
          effectRef.current.destroy?.();
        } catch {
          // Ignore teardown errors if WebGL context already lost
        }
        effectRef.current = null;
      }
    };
  }, [mounted, variant, isDark]);

  return (
    <div
      ref={containerRef}
      aria-hidden
      className={`pointer-events-none select-none overflow-hidden ${className}`}
    />
  );
}
