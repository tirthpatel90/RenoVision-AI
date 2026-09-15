"use client";

// Landing page — communicates the product in seconds:
// hero → live before/after proof → how it works → capabilities → why → limitations.

import { useState } from "react";
import { useAppStore } from "@/lib/client/store";
import { api } from "@/lib/client/api";
import { BeforeAfterSlider } from "./BeforeAfterSlider";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Home,
  Upload,
  ScanSearch,
  Palette,
  Sparkles,
  Ruler,
  Calculator,
  FileText,
  ShieldCheck,
  Clock,
  Wallet,
  ArrowRight,
  Loader2,
  Eye,
  Layers,
} from "lucide-react";

const HOW_IT_WORKS = [
  {
    icon: Upload,
    title: "Upload your home's photo",
    text: "A clear front-facing photo of your house exterior is all you need. We check quality, lighting and perspective before starting.",
  },
  {
    icon: ScanSearch,
    title: "AI maps the surfaces",
    text: "Walls, windows, balcony, pillars and parapet get detected automatically — and you can correct every region by hand.",
  },
  {
    icon: Palette,
    title: "Design with real materials",
    text: "Paints, stone cladding, tiles, textures, railings and panels from a real catalog with coverage, wastage and rates.",
  },
  {
    icon: Sparkles,
    title: "See the future of your home",
    text: "A structure-preserving AI visualization of your ACTUAL house — same roof, same windows, new surfaces.",
  },
  {
    icon: Calculator,
    title: "Get a transparent estimate",
    text: "Areas, quantities, wastage, material and labor costs — every formula visible, every rate editable.",
  },
  {
    icon: FileText,
    title: "Download the plan",
    text: "A professional PDF you can take to contractors: designs, measurements, quantities and cost assumptions.",
  },
];

const CAPABILITIES = [
  {
    icon: Eye,
    title: "Realistic visualization, not fantasy",
    text: "The AI redesign preserves your building's geometry, windows and roofline — you see YOUR house renovated, not a stock photo.",
  },
  {
    icon: Layers,
    title: "Material planning that adds up",
    text: "Every region can have its own material with per-category quantities: litres of paint, boxes of tiles, running feet of railing.",
  },
  {
    icon: Wallet,
    title: "Transparent cost engine",
    text: "No black-box pricing. Quantity × rate for materials, area × rate for labor, explicit wastage, and a low–high range. Edit any rate and totals update instantly.",
  },
];

export function LandingPage() {
  const { navigate, setUser } = useAppStore();
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);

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

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* ============ HEADER ============ */}
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur-md">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 h-16 flex items-center justify-between">
          <a href="#/" className="flex items-center gap-2.5" aria-label="RenoVision AI home">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Home className="h-4.5 w-4.5" aria-hidden />
            </span>
            <span className="font-display text-lg font-semibold tracking-tight">RenoVision<span className="text-primary"> AI</span></span>
          </a>
          <nav className="hidden md:flex items-center gap-6 text-sm text-muted-foreground" aria-label="Page sections">
            <a href="#how" className="hover:text-foreground transition-colors">How it works</a>
            <a href="#capabilities" className="hover:text-foreground transition-colors">Capabilities</a>
            <a href="#why" className="hover:text-foreground transition-colors">Why RenoVision</a>
            <a href="#limits" className="hover:text-foreground transition-colors">Limitations</a>
          </nav>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => navigate({ name: "auth", mode: "login" })}>
              Sign in
            </Button>
            <Button size="sm" onClick={() => navigate({ name: "auth", mode: "register" })}>
              Start Your Renovation
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* ============ HERO ============ */}
        <section className="hero-grain border-b border-border/60">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 pt-16 pb-14 md:pt-24 md:pb-20 grid lg:grid-cols-2 gap-10 lg:gap-14 items-center">
            <div>
              <Badge variant="outline" className="mb-5 border-primary/40 text-primary bg-primary/5">
                <Sparkles className="h-3 w-3 mr-1.5" aria-hidden />
                AI-assisted pre-construction planning
              </Badge>
              <h1 className="font-display text-4xl sm:text-5xl md:text-[3.4rem] leading-[1.08] font-semibold tracking-tight">
                See Your Home&rsquo;s Future <span className="text-primary">Before</span> You Renovate.
              </h1>
              <p className="mt-5 text-lg text-muted-foreground leading-relaxed max-w-xl">
                Upload your home&rsquo;s exterior, explore realistic renovation concepts, understand required
                materials and estimate your renovation budget — before construction begins.
              </p>
              <div className="mt-8 flex flex-col sm:flex-row gap-3">
                <Button size="lg" className="text-base h-12 px-7" onClick={() => navigate({ name: "auth", mode: "register" })}>
                  Start Your Renovation
                  <ArrowRight className="h-4 w-4 ml-1.5" aria-hidden />
                </Button>
                <Button size="lg" variant="outline" className="text-base h-12 px-7" onClick={exploreDemo} disabled={demoLoading}>
                  {demoLoading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden /> : null}
                  Explore Demo
                </Button>
              </div>
              {demoError ? <p className="mt-3 text-sm text-destructive" role="alert">{demoError}</p> : null}
              <p className="mt-4 text-sm text-muted-foreground">
                Explore Demo opens the shared sample project — a real house mapped, designed and estimated end-to-end.
              </p>
              <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
                <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-primary" aria-hidden /> Your photos stay private</span>
                <span className="inline-flex items-center gap-1.5"><Clock className="h-4 w-4 text-primary" aria-hidden /> Full plan in ~15 minutes</span>
                <span className="inline-flex items-center gap-1.5"><Ruler className="h-4 w-4 text-primary" aria-hidden /> Transparent measurements</span>
              </div>
            </div>
            <div>
              <BeforeAfterSlider
                beforeSrc="/demo/before.jpg"
                afterSrc="/demo/after.png"
                beforeLabel="Original"
                afterLabel="AI renovation concept"
                className="aspect-[16/10] shadow-2xl shadow-stone-900/15 ring-1 ring-border"
                rounded="rounded-2xl"
              />
              <p className="mt-3 text-center text-xs text-muted-foreground">
                Real output from the platform — the same house, re-cladded and repainted by the AI visualization.
              </p>
            </div>
          </div>
        </section>

        {/* ============ HOW IT WORKS ============ */}
        <section id="how" className="border-b border-border/60 py-16 md:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 className="font-display text-3xl md:text-4xl font-semibold tracking-tight text-center">
              From photo to contractor-ready plan
            </h2>
            <p className="mt-3 text-center text-muted-foreground max-w-2xl mx-auto">
              Six guided steps. Every stage is connected — your regions flow into your designs, your designs into
              measurements, your measurements into costs.
            </p>
            <ol className="mt-12 grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {HOW_IT_WORKS.map((s, i) => (
                <li key={s.title} className="group rounded-xl border border-border/80 bg-card p-6 transition-shadow hover:shadow-md">
                  <div className="flex items-center justify-between">
                    <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <s.icon className="h-5 w-5" aria-hidden />
                    </span>
                    <span className="font-display text-2xl text-border" aria-hidden>{String(i + 1).padStart(2, "0")}</span>
                  </div>
                  <h3 className="mt-4 text-base font-semibold">{s.title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ============ CAPABILITIES ============ */}
        <section id="capabilities" className="border-b border-border/60 py-16 md:py-20 bg-secondary/40">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 className="font-display text-3xl md:text-4xl font-semibold tracking-tight text-center">
              Built like a planning tool, not a toy
            </h2>
            <div className="mt-12 grid md:grid-cols-3 gap-5">
              {CAPABILITIES.map((c) => (
                <div key={c.title} className="rounded-xl border border-border/80 bg-card p-6">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <c.icon className="h-5 w-5" aria-hidden />
                  </span>
                  <h3 className="mt-4 text-base font-semibold">{c.title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{c.text}</p>
                </div>
              ))}
            </div>

            {/* before/after strip */}
            <div className="mt-12 rounded-2xl border border-border/80 bg-card p-6 md:p-8">
              <div className="grid md:grid-cols-3 gap-6 items-center">
                <div>
                  <h3 className="font-display text-2xl font-semibold">Compare before you commit</h3>
                  <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                    Drag the slider on the hero image — that&rsquo;s the actual comparison tool you get in the app.
                    Compare Original vs Design A, or Design A vs Design B, side by side or with the slider.
                  </p>
                </div>
                <div className="md:col-span-2">
                  <BeforeAfterSlider
                    beforeSrc="/demo/before.jpg"
                    afterSrc="/demo/after.png"
                    beforeLabel="Your house today"
                    afterLabel="Design A — Warm Modern"
                    className="aspect-[16/9] ring-1 ring-border"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ============ WHY ============ */}
        <section id="why" className="border-b border-border/60 py-16 md:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 grid lg:grid-cols-2 gap-12">
            <div>
              <h2 className="font-display text-3xl md:text-4xl font-semibold tracking-tight">
                Why homeowners plan here first
              </h2>
              <ul className="mt-6 space-y-4">
                {[
                  ["Decide with your eyes", "Most renovation regret comes from imagining a look wrong. See it on your actual house before spending a rupee."],
                  ["Know your quantities", "Walk into a paint shop knowing litres, boxes and running feet — with wastage included — instead of guessing."],
                  ["Compare concepts honestly", "Design A vs B with real totals, not vibes. Pick the concept that fits your budget."],
                  ["Take control of quotes", "When contractors quote, you have a line-by-line reference to negotiate against."],
                ].map(([title, text]) => (
                  <li key={title} className="flex gap-3.5">
                    <span className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                      <ShieldCheck className="h-3 w-3" aria-hidden />
                    </span>
                    <div>
                      <h3 className="text-sm font-semibold">{title}</h3>
                      <p className="mt-1 text-sm text-muted-foreground leading-relaxed">{text}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border border-border/80 bg-card p-6 md:p-8">
              <h3 className="font-display text-xl font-semibold">What&rsquo;s included — and what&rsquo;s not</h3>
              <div className="mt-5 space-y-4 text-sm">
                <div>
                  <p className="font-medium text-primary">Included</p>
                  <p className="mt-1 text-muted-foreground leading-relaxed">
                    Exterior renovation planning for residential buildings — independent houses, bungalows and
                    low-rise apartments: visualization, surface estimation, material quantities and indicative costs.
                  </p>
                </div>
                <div>
                  <p className="font-medium text-destructive">Not included</p>
                  <p className="mt-1 text-muted-foreground leading-relaxed">
                    Interior design, structural engineering calculations, safety certification, legally binding
                    estimates or architectural drawings. This platform advises — it does not certify.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ============ LIMITATIONS ============ */}
        <section id="limits" className="border-b border-border/60 py-14 bg-secondary/40">
          <div className="mx-auto max-w-3xl px-4 sm:px-6 text-center">
            <h2 className="font-display text-2xl font-semibold">Honest limitations</h2>
            <p className="mt-4 text-sm text-muted-foreground leading-relaxed">
              Visual measurements are approximate — camera perspective, unknown true dimensions, occlusion and
              unusual architecture all affect accuracy. Every estimate clearly shows its assumptions and confidence.
              Costs depend on location, market conditions and your contractor&rsquo;s quotation; treat our numbers as
              a planning range, not a final price. Where precision matters, enter your own reference measurement
              (like your main door size) and the whole model rescales.
            </p>
          </div>
        </section>

        {/* ============ CTA ============ */}
        <section className="py-16 md:py-20">
          <div className="mx-auto max-w-3xl px-4 sm:px-6 text-center">
            <h2 className="font-display text-3xl md:text-4xl font-semibold tracking-tight">
              Your home&rsquo;s next look is one photo away
            </h2>
            <p className="mt-3 text-muted-foreground">
              Free to explore. Your projects save automatically — come back anytime.
            </p>
            <div className="mt-7 flex flex-col sm:flex-row justify-center gap-3">
              <Button size="lg" className="h-12 px-7 text-base" onClick={() => navigate({ name: "auth", mode: "register" })}>
                Start Your Renovation
                <ArrowRight className="h-4 w-4 ml-1.5" aria-hidden />
              </Button>
              <Button size="lg" variant="outline" className="h-12 px-7 text-base" onClick={exploreDemo} disabled={demoLoading}>
                {demoLoading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden /> : null}
                Explore Demo
              </Button>
            </div>
          </div>
        </section>
      </main>

      {/* ============ FOOTER (sticky) ============ */}
      <footer className="mt-auto border-t border-border bg-card">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Home className="h-3.5 w-3.5" aria-hidden />
            </span>
            <span className="text-sm font-medium">RenoVision AI</span>
          </div>
          <p className="text-xs text-muted-foreground text-center sm:text-right max-w-md">
            Cost estimates are advisory and should be verified with local suppliers and contractors.
            Measurements are visual approximations, not architectural drawings.
          </p>
        </div>
      </footer>
    </div>
  );
}
