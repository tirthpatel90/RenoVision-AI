"use client";

// LandingPage — PropTech startup architectural studio landing page.
// Uses Vanta (waves + fog), Lenis smooth scroll, GSAP ScrollTrigger choreography,
// and Anime.js vector blueprint drawing + live tabular counters across Light and Dark themes.

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useAppStore } from "@/lib/client/store";
import { api } from "@/lib/client/api";
import { WIZARD_STEPS, CATEGORY_ORDER } from "@/lib/client/format";
import { useSmoothScroll } from "@/components/SmoothScrollProvider";
import { VantaBackdrop } from "@/components/VantaBackdrop";
import { AmbientElevationBg } from "@/components/AmbientElevationBg";
import { ScrollFacadeRevealSection } from "@/components/ScrollFacadeRevealSection";
import { AnimeCounter } from "@/components/AnimeCounter";
import { KineticMaterialRibbon } from "@/components/KineticMaterialRibbon";
import { SpotlightBentoCard } from "@/components/SpotlightBentoCard";
import { HeroInteractiveStage } from "@/components/HeroInteractiveStage";
import { ArchitecturalBlueprintSvg } from "@/components/ArchitecturalBlueprintSvg";
import { InteractiveFacadeShowcase } from "./InteractiveFacadeShowcase";
import { ArchitecturalScrollytelling } from "./ArchitecturalScrollytelling";
import { ArchitecturalRoiCalculator } from "./ArchitecturalRoiCalculator";
import { ArchitecturalFAQ } from "./ArchitecturalFAQ";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import {
  Home,
  ArrowRight,
  Loader2,
  ShieldCheck,
  Clock,
  Ruler,
  FileText,
  Lock,
  MapPin,
  Layers,
  Check,
  X,
} from "lucide-react";

gsap.registerPlugin(ScrollTrigger);

export function LandingPage() {
  const { navigate, setUser } = useAppStore();
  const { scrollTo } = useSmoothScroll();
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);
  const [lockMode, setLockMode] = useState<"locked" | "generic">("locked");

  const pageRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const heroCopyRef = useRef<HTMLDivElement>(null);
  const stageRevealRef = useRef<HTMLDivElement>(null);
  const showcaseWrapRef = useRef<HTMLDivElement>(null);
  const roiWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = pageRef.current;
    if (!root) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const ctx = gsap.context(() => {
      if (progressBarRef.current) {
        gsap.fromTo(
          progressBarRef.current,
          { scaleX: 0 },
          {
            scaleX: 1,
            ease: "none",
            scrollTrigger: {
              trigger: root,
              start: "top top",
              end: "bottom bottom",
              scrub: 0.2,
            },
          }
        );
      }

      if (prefersReduced) return;

      // Single crisp Hero arrival choreography
      const tl = gsap.timeline({ defaults: { ease: "power3.out", duration: 0.7 } });
      tl.from(".startup-hero-el", {
        y: 22,
        opacity: 0,
        stagger: 0.085,
        clearProps: "transform,opacity",
      }).from(
        ".startup-hero-stage",
        {
          y: 34,
          opacity: 0,
          duration: 0.85,
          clearProps: "transform,opacity",
        },
        "-=0.45"
      );

      // Scroll-scrubbed Hero parallax separation & stage scale expansion
      if (heroCopyRef.current) {
        gsap.to(heroCopyRef.current, {
          y: -38,
          opacity: 0.3,
          ease: "none",
          scrollTrigger: {
            trigger: heroCopyRef.current,
            start: "top 15%",
            end: "bottom 15%",
            scrub: 0.35,
          },
        });
      }

      if (stageRevealRef.current) {
        gsap.fromTo(
          stageRevealRef.current,
          { scale: 0.96, y: 16 },
          {
            scale: 1,
            y: 0,
            ease: "none",
            scrollTrigger: {
              trigger: stageRevealRef.current,
              start: "top 92%",
              end: "top 25%",
              scrub: 0.4,
            },
          }
        );
      }

      // Asymmetric Bento Grid clip-path uncurling reveal
      gsap.fromTo(
        ".bento-tile",
        { y: 28, opacity: 0, clipPath: "inset(10% 0% 0% 0% round 16px)" },
        {
          y: 0,
          opacity: 1,
          clipPath: "inset(0% 0% 0% 0% round 16px)",
          duration: 0.7,
          stagger: 0.09,
          ease: "power3.out",
          clearProps: "transform,opacity,clipPath",
          scrollTrigger: {
            trigger: ".bento-grid",
            start: "top 82%",
            once: true,
          },
        }
      );

      // Subtle scrubbed depth parallax inside Playground workbench
      if (showcaseWrapRef.current) {
        gsap.fromTo(
          showcaseWrapRef.current,
          { y: 24 },
          {
            y: -12,
            ease: "none",
            scrollTrigger: {
              trigger: showcaseWrapRef.current,
              start: "top bottom",
              end: "bottom top",
              scrub: 0.5,
            },
          }
        );
      }

      if (roiWrapRef.current) {
        gsap.fromTo(
          roiWrapRef.current,
          { y: 36 },
          {
            y: -10,
            ease: "none",
            scrollTrigger: {
              trigger: roiWrapRef.current,
              start: "top bottom",
              end: "bottom top",
              scrub: 0.5,
            },
          }
        );
      }
    }, root);

    return () => ctx.revert();
  }, []);

  const exploreDemo = async () => {
    setDemoLoading(true);
    setDemoError(null);
    try {
      const res = await api.post<{ user: NonNullable<unknown> }>("/api/auth/demo");
      setUser(res.user as never);
      navigate({ name: "dashboard" });
    } catch (err) {
      setDemoError(err instanceof Error ? err.message : "Couldn't start the demo. Please try again.");
    } finally {
      setDemoLoading(false);
    }
  };

  const handleAnchor = (e: React.MouseEvent<HTMLAnchorElement>, selector: string) => {
    e.preventDefault();
    scrollTo(selector, -84);
  };

  return (
    <div ref={pageRef} className="min-h-screen flex flex-col bg-background relative">
      {/* Continuous subtle drifting background atmosphere & elevation depth gauge */}
      <AmbientElevationBg />

      {/* ============ FLOATING STARTUP GLASS DOCK NAV ============ */}
      <div className="sticky top-0 z-40 pt-3 px-3 sm:px-6 pointer-events-none">
        <header className="pointer-events-auto relative mx-auto max-w-6xl rounded-2xl border border-border/80 bg-background/85 dark:bg-[#111216]/85 backdrop-blur-xl shadow-lg overflow-hidden">
          <div className="px-4 sm:px-5 h-14 flex items-center justify-between gap-4">
            <a
              href="#/"
              onClick={(e) => {
                e.preventDefault();
                scrollTo(0);
              }}
              className="flex items-center gap-2.5 shrink-0"
              aria-label="RenoVision AI home"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <Home className="h-4 w-4" aria-hidden />
              </span>
              <span className="font-display text-base sm:text-lg font-semibold tracking-tight">
                RenoVision<span className="text-primary"> AI</span>
              </span>
            </a>

            <nav className="hidden md:flex items-center gap-6 text-sm text-muted-foreground" aria-label="Primary">
              <a href="#reveal" onClick={(e) => handleAnchor(e, "#reveal")} className="hover:text-foreground transition-colors">
                Transform
              </a>
              <a href="#bento" onClick={(e) => handleAnchor(e, "#bento")} className="hover:text-foreground transition-colors">
                Engine
              </a>
              <a href="#workflow" onClick={(e) => handleAnchor(e, "#workflow")} className="hover:text-foreground transition-colors">
                Workflow
              </a>
              <a href="#playground" onClick={(e) => handleAnchor(e, "#playground")} className="hover:text-foreground transition-colors">
                Cost Studio
              </a>
              <a href="#faq" onClick={(e) => handleAnchor(e, "#faq")} className="hover:text-foreground transition-colors">
                FAQ
              </a>
            </nav>

            <div className="flex items-center gap-2">
              <ThemeToggle />
              <Button variant="ghost" size="sm" onClick={() => navigate({ name: "auth", mode: "login" })}>
                Sign in
              </Button>
              <Button size="sm" className="rounded-lg" onClick={() => navigate({ name: "auth", mode: "register" })}>
                Start free
                <ArrowRight className="h-3.5 w-3.5 ml-1" aria-hidden />
              </Button>
            </div>
          </div>

          {/* Scrubbed GSAP Progress Hairline */}
          <div
            ref={progressBarRef}
            className="h-[2px] w-full bg-primary origin-left"
            style={{ transform: "scaleX(0)" }}
            aria-hidden
          />
        </header>
      </div>

      <main className="flex-1 relative z-10">
        {/* ============ FULL-BLEED EDITORIAL STARTUP HERO (VANTA WAVES) ============ */}
        <section className="relative pt-12 pb-16 md:pt-16 md:pb-24 overflow-hidden">
          <VantaBackdrop
            variant="waves"
            className="absolute inset-0 w-full h-full vanta-radial-fade opacity-90 dark:opacity-90"
          />
          <div
            className="absolute inset-0 pointer-events-none bg-gradient-to-b from-background/40 via-background/15 to-background"
            aria-hidden
          />

          <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6">
            {/* Editorial Top Hero Copy */}
            <div
              ref={heroCopyRef}
              className="mx-auto max-w-3xl text-center rounded-3xl px-4 py-5 bg-[radial-gradient(ellipse_at_center,rgba(246,244,239,0.92)_0%,rgba(246,244,239,0.74)_56%,transparent_100%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(8,9,11,0.88)_0%,rgba(8,9,11,0.55)_56%,transparent_100%)]"
            >
              <div className="startup-hero-el inline-flex items-center gap-2 rounded-full border border-border bg-card/85 px-3.5 py-1 text-xs font-medium text-foreground mb-6 backdrop-blur-sm">
                <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden />
                <span>Exterior renovation studio &amp; INR quantity engine</span>
              </div>

              <h1 className="startup-hero-el font-display text-4xl sm:text-6xl md:text-[4rem] leading-[1.03] font-semibold tracking-tight text-foreground">
                See Your Home Renovated Before Spending a Rupee
              </h1>

              <p className="startup-hero-el mt-5 text-base sm:text-lg text-muted-foreground leading-relaxed max-w-2xl mx-auto">
                Upload one street photo to map exterior surfaces, test real building materials on your exact roofline and windows, and export an itemized INR contractor estimate.
              </p>

              <div className="startup-hero-el mt-8 flex flex-col sm:flex-row justify-center gap-3">
                <Button
                  size="lg"
                  className="h-12 px-7 text-base rounded-xl shadow-md"
                  onClick={() => navigate({ name: "auth", mode: "register" })}
                >
                  Start Your Renovation
                  <ArrowRight className="h-4 w-4 ml-1.5" aria-hidden />
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  className="h-12 px-7 text-base rounded-xl bg-card/80 backdrop-blur-sm hover:bg-card"
                  onClick={exploreDemo}
                  disabled={demoLoading}
                >
                  {demoLoading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden /> : null}
                  Explore Demo Project
                </Button>
              </div>

              {demoError ? (
                <p className="mt-3 text-sm text-destructive" role="alert">
                  {demoError}
                </p>
              ) : null}

              <div className="startup-hero-el mt-6 flex flex-wrap justify-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-primary" aria-hidden />
                  Private project storage
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-primary" aria-hidden />
                  {WIZARD_STEPS.length}-step guided workflow (~15 min)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Ruler className="h-3.5 w-3.5 text-primary" aria-hidden />
                  Editable door-scale calibration
                </span>
              </div>
            </div>

            {/* Wide Flagship Multi-Mode Stage */}
            <div ref={stageRevealRef} className="startup-hero-stage mt-10 md:mt-12">
              <HeroInteractiveStage />
            </div>
          </div>
        </section>

        {/* ============ KINETIC MATERIAL RIBBON ============ */}
        <KineticMaterialRibbon />

        {/* ============ STICKY SCROLL-SCRUBBED FACADE WIPE REVEAL ============ */}
        <div id="reveal">
          <ScrollFacadeRevealSection />
        </div>

        {/* ============ ASYMMETRIC STARTUP BENTO ENGINE ============ */}
        <section id="bento" className="py-20 md:py-28 border-b border-border/60">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-12">
              <div className="max-w-xl">
                <h2 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-semibold tracking-tight leading-[1.1]">
                  Built like a technical estimator, not a generic filter
                </h2>
              </div>
              <p className="text-sm text-muted-foreground max-w-sm leading-relaxed">
                Every design links polygon masks directly to manufacturer coverage rules across {CATEGORY_ORDER.length} finish categories.
              </p>
            </div>

            <div className="bento-grid grid lg:grid-cols-12 gap-5">
              {/* Tile 1: Geometry Lock Toggle Showcase */}
              <SpotlightBentoCard className="bento-tile lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-display text-xl sm:text-2xl font-semibold">
                    Structure-preserved rendering
                  </h3>
                  <div className="inline-flex rounded-lg border border-border bg-secondary/70 p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setLockMode("locked")}
                      className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                        lockMode === "locked" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
                      }`}
                    >
                      RenoVision Lock
                    </button>
                    <button
                      type="button"
                      onClick={() => setLockMode("generic")}
                      className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                        lockMode === "generic" ? "bg-destructive text-white" : "text-muted-foreground"
                      }`}
                    >
                      Unconstrained AI
                    </button>
                  </div>
                </div>

                <p className="mt-3 text-sm text-muted-foreground leading-relaxed max-w-xl">
                  Windows, lintels, beams, and roofline geometry stay anchored in place. Materials change only inside your approved wall, pillar, balcony, and parapet masks.
                </p>

                <div className="mt-6 grid sm:grid-cols-3 gap-3">
                  {[
                    {
                      label: "Window frames",
                      locked: "Original openings untouched",
                      generic: "Resized or hallucinated",
                    },
                    {
                      label: "Roofline pitch",
                      locked: "100% locked to house photo",
                      generic: "Replaced with stock roof",
                    },
                    {
                      label: "Structural columns",
                      locked: "Retained at exact pixel coordinates",
                      generic: "Moved or omitted",
                    },
                  ].map((row) => (
                    <div
                      key={row.label}
                      className="rounded-xl border border-border/80 bg-secondary/40 p-3.5 text-xs"
                    >
                      <span className="font-medium text-foreground block">{row.label}</span>
                      <div className="mt-2 flex items-start gap-1.5">
                        {lockMode === "locked" ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" aria-hidden />
                            <span className="text-muted-foreground">{row.locked}</span>
                          </>
                        ) : (
                          <>
                            <X className="h-3.5 w-3.5 text-destructive shrink-0 mt-0.5" aria-hidden />
                            <span className="text-muted-foreground">{row.generic}</span>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </SpotlightBentoCard>

              {/* Tile 2: Polygon Subtraction Math */}
              <SpotlightBentoCard className="bento-tile lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between">
                <div>
                  <h3 className="font-display text-xl sm:text-2xl font-semibold">
                    Opening deduction math
                  </h3>
                  <p className="mt-2.5 text-sm text-muted-foreground leading-relaxed">
                    Window and door voids are automatically subtracted from wall area polygons so paint and stone quantities aren&rsquo;t padded.
                  </p>
                </div>

                <div className="mt-6 rounded-xl border border-border bg-secondary/45 p-4 font-mono text-xs space-y-2.5">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Gross facade span</span>
                    <span className="text-foreground font-semibold">
                      <AnimeCounter value={840} triggerOnView duration={700} /> sq ft
                    </span>
                  </div>
                  <div className="flex justify-between text-destructive">
                    <span>- Protected openings (3)</span>
                    <span>
                      -<AnimeCounter value={160} triggerOnView duration={700} /> sq ft
                    </span>
                  </div>
                  <div className="pt-2 border-t border-border flex justify-between text-sm font-semibold text-primary">
                    <span>= Net paintable area</span>
                    <span>
                      <AnimeCounter value={680} triggerOnView duration={800} /> sq ft
                    </span>
                  </div>
                </div>
              </SpotlightBentoCard>

              {/* Tile 3: Transparent INR Formulas */}
              <SpotlightBentoCard className="bento-tile lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between">
                <div>
                  <h3 className="font-display text-xl sm:text-2xl font-semibold">
                    Every INR line stays editable
                  </h3>
                  <p className="mt-2.5 text-sm text-muted-foreground leading-relaxed">
                    Override local material rates, civil contractor labor rates, or wastage percentages anytime — low and high budgets recalculate live.
                  </p>
                </div>

                <div className="mt-6 rounded-xl border border-border bg-secondary/45 p-4 space-y-2 text-xs font-mono">
                  <div className="text-muted-foreground">
                    qty = ceil((netArea / coverage) × (1 + wastage))
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-border">
                    <span className="text-muted-foreground">Material total</span>
                    <span className="text-foreground font-semibold">qty × unitRateINR</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Labor total</span>
                    <span className="text-foreground font-semibold">area × laborRateINR</span>
                  </div>
                </div>
              </SpotlightBentoCard>

              {/* Tile 4: Contractor Dossier Preview Stack */}
              <SpotlightBentoCard className="bento-tile lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between group">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="max-w-md">
                    <h3 className="font-display text-xl sm:text-2xl font-semibold">
                      Contractor-ready PDF dossier
                    </h3>
                    <p className="mt-2.5 text-sm text-muted-foreground leading-relaxed">
                      Export side-by-side concepts, surface area schedules, paint litres, tile boxes, and assumptions to hand straight to suppliers for transparent bidding.
                    </p>
                  </div>
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
                    <FileText className="h-5 w-5" aria-hidden />
                  </span>
                </div>

                {/* Layered architectural cards fanning on hover */}
                <div className="mt-6 grid sm:grid-cols-3 gap-3">
                  {[
                    { code: "Sheet 01", title: "Visual Concepts", detail: "Original vs preferred look" },
                    { code: "Sheet 02", title: "Quantity Schedule", detail: "Litres, boxes, running ft" },
                    { code: "Sheet 03", title: "Rate Assumptions", detail: "Editable INR budget band" },
                  ].map((sheet, idx) => (
                    <div
                      key={sheet.code}
                      className="rounded-xl border border-border bg-background/90 p-3.5 transition-transform duration-300 group-hover:-translate-y-1"
                      style={{ transitionDelay: `${idx * 40}ms` }}
                    >
                      <span className="text-[11px] font-mono text-primary block">{sheet.code}</span>
                      <span className="text-sm font-semibold text-foreground mt-1 block">{sheet.title}</span>
                      <span className="text-xs text-muted-foreground mt-0.5 block">{sheet.detail}</span>
                    </div>
                  ))}
                </div>
              </SpotlightBentoCard>
            </div>
          </div>
        </section>

        {/* ============ 6-STAGE ARCHITECTURAL WORKFLOW ============ */}
        <section id="workflow">
          <ArchitecturalScrollytelling />
        </section>

        {/* ============ CONCEPT & COST PLAYGROUND (VANTA NET BACKDROP) ============ */}
        <section id="playground" className="relative py-20 md:py-28 border-b border-border/60 bg-secondary/35 overflow-hidden">
          <VantaBackdrop
            variant="net"
            className="absolute inset-0 w-full h-full opacity-80 dark:opacity-65"
          />
          <div
            className="absolute inset-0 pointer-events-none bg-gradient-to-b from-background/55 via-transparent to-background/60"
            aria-hidden
          />
          <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 space-y-12">
            <div ref={showcaseWrapRef}>
              <InteractiveFacadeShowcase />
            </div>
            <div ref={roiWrapRef}>
              <ArchitecturalRoiCalculator />
            </div>
          </div>
        </section>

        {/* ============ HONEST SCOPE & INTERACTIVE FAQ SPLIT ============ */}
        <section id="faq" className="py-20 md:py-24 border-b border-border/60">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 grid lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-5">
              <div className="rounded-2xl border border-border bg-card p-6 sm:p-7">
                <h2 className="font-display text-2xl font-semibold text-foreground">
                  Scope &amp; transparent limits
                </h2>
                <div className="mt-5 space-y-4 text-sm">
                  <div>
                    <p className="font-semibold text-primary">Included in RenoVision</p>
                    <p className="mt-1 text-muted-foreground leading-relaxed">
                      Exterior renovation planning for houses, bungalows, and low-rise facades: visualization, surface measurement, material quantities, and indicative INR budgets.
                    </p>
                  </div>
                  <div className="pt-4 border-t border-border/70">
                    <p className="font-semibold text-destructive">Not included</p>
                    <p className="mt-1 text-muted-foreground leading-relaxed">
                      Interior layout design, structural engineering sign-off, statutory certification, or legally binding contractor quotations.
                    </p>
                  </div>
                  <div className="pt-4 border-t border-border/70">
                    <p className="font-semibold text-foreground">Improving measurement accuracy</p>
                    <p className="mt-1 text-muted-foreground leading-relaxed">
                      Camera angle and tree occlusion affect visual sizing. Enter one known reference measurement (such as your main door height) to rescale the entire elevation.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7">
              <ArchitecturalFAQ />
            </div>
          </div>
        </section>

        {/* ============ VANTA FOG OBSIDIAN FINALE CTA ============ */}
        <section className="py-20 md:py-28 bg-background">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="relative rounded-3xl overflow-hidden bg-[#08090b] border border-stone-800 shadow-2xl px-6 py-16 sm:px-12 md:py-24 text-center">
              <VantaBackdrop variant="fog" forceDark className="absolute inset-0 w-full h-full opacity-90" />
              <div
                className="absolute inset-0 pointer-events-none bg-gradient-to-b from-[#08090b]/55 via-[#08090b]/40 to-[#08090b]/80"
                aria-hidden
              />
              {/* Subtle CAD watermark inside obsidian finale */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center opacity-15 text-[#e08b52]">
                <ArchitecturalBlueprintSvg className="w-[460px] h-auto" />
              </div>

              <div className="relative z-10 mx-auto max-w-2xl">
                <h2 className="font-display text-3xl sm:text-5xl font-semibold tracking-tight text-white leading-[1.08]">
                  Plan your facade before contractors pick up a brush
                </h2>
                <p className="mt-4 text-base text-stone-300 leading-relaxed max-w-xl mx-auto">
                  Start with the sample residence or upload your own front-facing house photo — your designs, measurements, and PDF briefs save automatically.
                </p>

                <div className="mt-8 flex flex-col sm:flex-row justify-center gap-3">
                  <Button
                    size="lg"
                    className="h-12 px-8 text-base font-semibold rounded-xl bg-[#e08b52] hover:bg-[#cf7c44] text-[#08090b] shadow-lg"
                    onClick={() => navigate({ name: "auth", mode: "register" })}
                  >
                    Create Free Account
                    <ArrowRight className="h-4 w-4 ml-1.5" aria-hidden />
                  </Button>
                  <Button
                    size="lg"
                    variant="outline"
                    className="h-12 px-8 text-base rounded-xl border-white/25 bg-black/35 text-white hover:bg-white/10"
                    onClick={exploreDemo}
                    disabled={demoLoading}
                  >
                    {demoLoading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden /> : null}
                    Open Demo Workspace
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ============ STARTUP FOOTER ============ */}
      <footer className="relative z-10 border-t border-border bg-card dark:bg-[#0d0e12]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-10 md:gap-6">
            <div className="col-span-2 md:col-span-1">
              <a
                href="#/"
                onClick={(e) => {
                  e.preventDefault();
                  scrollTo(0);
                }}
                className="flex items-center gap-2.5 mb-3.5"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <Home className="h-4 w-4" aria-hidden />
                </span>
                <span className="font-display text-base font-semibold tracking-tight">
                  RenoVision<span className="text-primary"> AI</span>
                </span>
              </a>
              <p className="text-xs text-muted-foreground leading-relaxed max-w-[220px]">
                Exterior house renovation visualization, surface mapping, and transparent INR estimation.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground border border-border rounded-full px-2.5 py-1">
                  <Layers className="h-3 w-3 text-primary" aria-hidden />
                  7 material groups
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground border border-border rounded-full px-2.5 py-1">
                  <MapPin className="h-3 w-3 text-primary" aria-hidden />
                  INR formatting
                </span>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-foreground mb-3.5">Platform</p>
              <ul className="space-y-2.5 text-sm text-muted-foreground">
                <li>
                  <a href="#workflow" onClick={(e) => handleAnchor(e, "#workflow")} className="hover:text-foreground transition-colors">
                    8-step workflow
                  </a>
                </li>
                <li>
                  <a href="#bento" onClick={(e) => handleAnchor(e, "#bento")} className="hover:text-foreground transition-colors">
                    Estimation engine
                  </a>
                </li>
                <li>
                  <a href="#playground" onClick={(e) => handleAnchor(e, "#playground")} className="hover:text-foreground transition-colors">
                    Cost simulator
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <p className="text-xs font-semibold text-foreground mb-3.5">Resources</p>
              <ul className="space-y-2.5 text-sm text-muted-foreground">
                <li>
                  <button
                    type="button"
                    onClick={exploreDemo}
                    className="hover:text-foreground transition-colors text-left"
                  >
                    Live demo project
                  </button>
                </li>
                <li>
                  <a href="#faq" onClick={(e) => handleAnchor(e, "#faq")} className="hover:text-foreground transition-colors">
                    FAQ &amp; scope
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <p className="text-xs font-semibold text-foreground mb-3.5">Workspace</p>
              <ul className="space-y-2.5 text-sm text-muted-foreground">
                <li>
                  <button
                    type="button"
                    onClick={() => navigate({ name: "auth", mode: "register" })}
                    className="hover:text-foreground transition-colors text-left"
                  >
                    Create account
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => navigate({ name: "auth", mode: "login" })}
                    className="hover:text-foreground transition-colors text-left"
                  >
                    Sign in
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 pt-6 border-t border-border/70 flex flex-col sm:flex-row items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">&copy; {new Date().getFullYear()} RenoVision AI.</p>
            <p className="text-xs text-muted-foreground text-center sm:text-right max-w-md">
              Estimates are advisory and rely on user-editable rates. Measurements are visual approximations.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
