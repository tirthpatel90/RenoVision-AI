"use client";

// AmbientElevationBg — continuous drifting atmospheric washes and GSAP-scrubbed
// architectural compass vector arcs behind page sections in Light and Dark themes.

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

export function AmbientElevationBg() {
  const rootRef = useRef<HTMLDivElement>(null);
  const orbTopRef = useRef<HTMLDivElement>(null);
  const orbMidRef = useRef<HTMLDivElement>(null);
  const orbBotRef = useRef<HTMLDivElement>(null);
  const ringLeftRef = useRef<SVGSVGElement>(null);
  const ringRightRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const ctx = gsap.context(() => {
      if (orbTopRef.current) {
        gsap.to(orbTopRef.current, {
          x: 70,
          y: -40,
          scale: 1.1,
          duration: 13,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
        });
      }
      if (orbMidRef.current) {
        gsap.to(orbMidRef.current, {
          x: -75,
          y: 45,
          scale: 0.92,
          duration: 16,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
        });
      }
      if (orbBotRef.current) {
        gsap.to(orbBotRef.current, {
          x: 50,
          y: 35,
          duration: 14,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
        });
      }

      ScrollTrigger.create({
        trigger: document.documentElement,
        start: "top top",
        end: "bottom bottom",
        scrub: 0.35,
        onUpdate: (self) => {
          const p = self.progress;
          if (orbMidRef.current) {
            gsap.set(orbMidRef.current, { yPercent: -22 + p * 38 });
          }
          if (orbBotRef.current) {
            gsap.set(orbBotRef.current, { yPercent: 18 - p * 34 });
          }
          if (ringLeftRef.current) {
            gsap.set(ringLeftRef.current, { rotation: p * 140 });
          }
          if (ringRightRef.current) {
            gsap.set(ringRightRef.current, { rotation: -p * 180 });
          }
        },
      });
    }, root);

    return () => ctx.revert();
  }, []);

  return (
    <div ref={rootRef} className="pointer-events-none select-none" aria-hidden>
      <div className="fixed inset-0 overflow-hidden z-0">
        <div
          ref={orbTopRef}
          className="absolute -top-36 -right-32 w-[560px] h-[560px] rounded-full opacity-[0.22] dark:opacity-[0.14] blur-[100px]"
          style={{ background: "radial-gradient(circle, rgba(196, 101, 43, 0.72) 0%, transparent 70%)" }}
        />
        <div
          ref={orbMidRef}
          className="absolute top-[38%] -left-44 w-[540px] h-[540px] rounded-full opacity-[0.2] dark:opacity-[0.12] blur-[110px]"
          style={{ background: "radial-gradient(circle, rgba(224, 139, 82, 0.68) 0%, transparent 72%)" }}
        />
        <div
          ref={orbBotRef}
          className="absolute -bottom-36 right-[8%] w-[500px] h-[500px] rounded-full opacity-[0.16] dark:opacity-[0.1] blur-[110px]"
          style={{ background: "radial-gradient(circle, rgba(22, 128, 91, 0.55) 0%, transparent 72%)" }}
        />

        <svg
          ref={ringLeftRef}
          viewBox="0 0 320 320"
          fill="none"
          className="absolute -left-28 top-[24%] w-[360px] h-[360px] text-primary/20 dark:text-primary/15 will-change-transform"
        >
          <circle cx="160" cy="160" r="145" stroke="currentColor" strokeWidth="1" strokeDasharray="6 8" />
          <circle cx="160" cy="160" r="108" stroke="currentColor" strokeWidth="0.9" strokeOpacity="0.65" />
          <line x1="160" y1="6" x2="160" y2="34" stroke="currentColor" strokeWidth="1.2" />
          <line x1="160" y1="286" x2="160" y2="314" stroke="currentColor" strokeWidth="1.2" />
          <line x1="6" y1="160" x2="34" y2="160" stroke="currentColor" strokeWidth="1.2" />
          <line x1="286" y1="160" x2="314" y2="160" stroke="currentColor" strokeWidth="1.2" />
        </svg>

        <svg
          ref={ringRightRef}
          viewBox="0 0 360 360"
          fill="none"
          className="hidden md:block absolute -right-32 bottom-[14%] w-[420px] h-[420px] text-primary/20 dark:text-primary/15 will-change-transform"
        >
          <circle cx="180" cy="180" r="168" stroke="currentColor" strokeWidth="1" strokeDasharray="3 9" />
          <circle cx="180" cy="180" r="126" stroke="currentColor" strokeWidth="1" strokeOpacity="0.55" />
          <path d="M180 12 A168 168 0 0 1 348 180" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      </div>
    </div>
  );
}
