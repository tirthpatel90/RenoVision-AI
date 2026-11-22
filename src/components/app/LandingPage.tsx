"use client";

// Landing page — communicates the product in seconds:
// hero → live before/after proof → how it works → capabilities → why → limitations → CTA → footer.

import { useState } from "react";
import { motion, useScroll, useSpring, type Variants } from "framer-motion";
import { useAppStore } from "@/lib/client/store";
import { api } from "@/lib/client/api";
import { BeforeAfterSlider } from "./BeforeAfterSlider";
import { InteractiveFacadeShowcase } from "./InteractiveFacadeShowcase";
import { ArchitecturalScrollytelling } from "./ArchitecturalScrollytelling";
import { ArchitecturalRoiCalculator } from "./ArchitecturalRoiCalculator";
import { ArchitecturalFAQ } from "./ArchitecturalFAQ";
import { ThemeToggle } from "@/components/ThemeToggle";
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
  Star,
  MapPin,
  Lock,
  TrendingUp,
  Users,
  Zap,
} from "lucide-react";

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

const STATS = [
  { icon: Users, value: "2,400+", label: "Home plans created" },
  { icon: TrendingUp, value: "₹12Cr+", label: "Renovation value planned" },
  { icon: Zap, value: "~15 min", label: "Full plan generation" },
  { icon: Star, value: "4.9 / 5", label: "Average rating" },
];

const FOOTER_LINKS = {
  Product: ["How it works", "Capabilities", "Why RenoVision", "FAQ"],
  Resources: ["Demo project", "Material catalog", "Cost guide", "Limitations"],
  Legal: ["Privacy policy", "Terms of use", "Data retention"],
};

// Shared animation variants
const fadeUp: Variants = {
  hidden: { opacity: 0, y: 24 },
  visible: (i: number = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.6, ease: "easeOut", delay: i * 0.08 },
  }),
};

export function LandingPage() {
  const { navigate, setUser } = useAppStore();
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);

  // Smooth scroll progress indicator
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 100,
    damping: 30,
    restDelta: 0.001,
  });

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
        {/* Scroll Progress Beam */}
        <motion.div
          className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-primary via-amber-500 to-primary origin-left z-50"
          style={{ scaleX }}
        />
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
            <a href="#faq" className="hover:text-foreground transition-colors">FAQ</a>
            <a href="#limits" className="hover:text-foreground transition-colors">Limitations</a>
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle />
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
        <section className="hero-grain border-b border-border/60 relative overflow-hidden">
          <div className="atmospheric-glow" aria-hidden />

          <div className="mx-auto max-w-6xl px-4 sm:px-6 pt-16 pb-14 md:pt-24 md:pb-20 grid lg:grid-cols-2 gap-10 lg:gap-14 items-center relative z-10">
            {/* LEFT: staggered entrance */}
            <motion.div
              initial="hidden"
              animate="visible"
              variants={{
                hidden: {},
                visible: { transition: { staggerChildren: 0.11, delayChildren: 0.05 } },
              }}
            >
              {/* Badge */}
              <motion.div
                variants={{
                  hidden: { opacity: 0, y: -16 },
                  visible: { opacity: 1, y: 0, transition: { duration: 0.5, ease: "easeOut" } },
                }}
                className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 dark:bg-primary/15 dark:border-primary/40 px-3.5 py-1 text-xs font-medium text-primary mb-5 shadow-sm backdrop-blur-sm"
              >
                <span className="flex h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="font-mono tracking-tight font-semibold">Next-Gen Exterior Architecture &amp; Cost Engine</span>
              </motion.div>

              {/* H1 */}
              <motion.h1
                variants={{
                  hidden: { opacity: 0, y: 28 },
                  visible: { opacity: 1, y: 0, transition: { duration: 0.65, ease: [0.22, 1, 0.36, 1] } },
                }}
                className="font-display text-4xl sm:text-5xl md:text-[3.5rem] leading-[1.08] font-semibold tracking-tight text-foreground"
              >
                See Your Home&rsquo;s Future{" "}
                <span className="text-primary italic font-normal">Before</span> You Renovate.
              </motion.h1>

              {/* Sub-copy */}
              <motion.p
                variants={{
                  hidden: { opacity: 0, y: 20 },
                  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: "easeOut" } },
                }}
                className="mt-5 text-lg text-muted-foreground leading-relaxed max-w-xl"
              >
                Upload your home&rsquo;s exterior, explore realistic renovation concepts, understand required
                materials and estimate your renovation budget — before construction begins.
              </motion.p>

              {/* CTA buttons */}
              <motion.div
                variants={{
                  hidden: { opacity: 0, y: 18 },
                  visible: { opacity: 1, y: 0, transition: { duration: 0.55, ease: "easeOut" } },
                }}
                className="mt-8 flex flex-col sm:flex-row gap-3"
              >
                <Button
                  size="lg"
                  className="text-base h-12 px-7 shadow-lg shadow-primary/20 hover:shadow-xl hover:shadow-primary/30 transition-all duration-300"
                  onClick={() => navigate({ name: "auth", mode: "register" })}
                >
                  Start Your Renovation
                  <ArrowRight className="h-4 w-4 ml-1.5" aria-hidden />
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  className="text-base h-12 px-7 backdrop-blur-sm bg-background/60 hover:bg-background/90 transition-all"
                  onClick={exploreDemo}
                  disabled={demoLoading}
                >
                  {demoLoading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden /> : null}
                  Explore Demo Project
                </Button>
              </motion.div>

              {demoError ? <p className="mt-3 text-sm text-destructive" role="alert">{demoError}</p> : null}

              <motion.p
                variants={{
                  hidden: { opacity: 0 },
                  visible: { opacity: 1, transition: { duration: 0.5 } },
                }}
                className="mt-4 text-xs text-muted-foreground"
              >
                Opens our sample project — a real two-storey home mapped, designed and estimated end-to-end.
              </motion.p>

              {/* Trust signals */}
              <motion.div
                variants={{
                  hidden: { opacity: 0, y: 12 },
                  visible: { opacity: 1, y: 0, transition: { duration: 0.5, ease: "easeOut" } },
                }}
                className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground pt-6 border-t border-border/50"
              >
                <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-primary" aria-hidden />Your photos stay private</span>
                <span className="inline-flex items-center gap-1.5"><Clock className="h-4 w-4 text-primary" aria-hidden />Full plan in ~15 minutes</span>
                <span className="inline-flex items-center gap-1.5"><Ruler className="h-4 w-4 text-primary" aria-hidden />Transparent measurements</span>
              </motion.div>
            </motion.div>

            {/* RIGHT: image pane entrance */}
            <motion.div
              className="relative"
              initial={{ opacity: 0, x: 40, scale: 0.97 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1], delay: 0.2 }}
            >
              <div className="absolute -inset-4 rounded-3xl bg-gradient-to-tr from-primary/10 via-amber-500/5 to-transparent blur-2xl -z-10" />
              <BeforeAfterSlider
                beforeSrc="/demo/before.jpg"
                afterSrc="/demo/after.png"
                beforeLabel="Original House"
                afterLabel="AI Renovation Concept"
                className="aspect-[16/10] shadow-2xl shadow-stone-900/20 ring-1 ring-border/80"
                rounded="rounded-2xl"
              />
              <div className="mt-3.5 flex items-center justify-between text-xs text-muted-foreground px-1">
                <span className="font-mono text-[11px] text-muted-foreground/80">Structure-preserved visualization</span>
                <span className="flex items-center gap-1 font-mono text-[11px] text-primary">
                  <Sparkles className="h-3 w-3" /> Drag to inspect surfaces
                </span>
              </div>
            </motion.div>
          </div>
        </section>

        {/* ============ SOCIAL PROOF STATS BAR ============ */}
        <section className="border-b border-border/60 bg-secondary/40 dark:bg-secondary/20 py-5">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-6 md:gap-0 md:divide-x divide-border/60">
              {STATS.map((s, i) => (
                <motion.div
                  key={s.label}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.5, delay: i * 0.08 }}
                  className="flex flex-col items-center gap-1 text-center md:px-6"
                >
                  <s.icon className="h-4 w-4 text-primary mb-0.5" aria-hidden />
                  <span className="font-display text-2xl font-semibold tracking-tight text-foreground">{s.value}</span>
                  <span className="text-xs text-muted-foreground">{s.label}</span>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* ============ SCROLLYTELLING JOURNEY ============ */}
        <section id="how">
          <ArchitecturalScrollytelling />
        </section>

        {/* ============ CAPABILITIES ============ */}
        <section id="capabilities" className="border-b border-border/60 py-16 md:py-24 bg-secondary/30 relative">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-80px" }}
              transition={{ duration: 0.6 }}
              className="text-center max-w-2xl mx-auto"
            >
              <Badge variant="outline" className="mb-3 border-primary/30 text-primary bg-primary/5">
                Precision &amp; Architecture
              </Badge>
              <h2 className="font-display text-3xl md:text-4xl font-semibold tracking-tight">
                Built like a planning tool, not a toy
              </h2>
              <p className="mt-3 text-muted-foreground">
                Engineered with spatial polygon boundaries, Indian numbering standards, and real supplier formulas.
              </p>
            </motion.div>

            <div className="mt-12 grid md:grid-cols-3 gap-6">
              {CAPABILITIES.map((c, i) => (
                <motion.div
                  key={c.title}
                  custom={i}
                  variants={fadeUp}
                  initial="hidden"
                  whileInView="visible"
                  viewport={{ once: true, margin: "-60px" }}
                  className="rounded-2xl border border-border/80 dark:border-border/60 bg-card p-7 shadow-sm hover:shadow-lg transition-all duration-300 hover:border-primary/40 dark:hover:border-primary/50 group"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary mb-5 group-hover:bg-primary/15 transition-colors">
                    <c.icon className="h-6 w-6" aria-hidden />
                  </span>
                  <h3 className="text-lg font-semibold tracking-tight">{c.title}</h3>
                  <p className="mt-2.5 text-sm text-muted-foreground leading-relaxed">{c.text}</p>
                </motion.div>
              ))}
            </div>

            {/* Live Interactive Comparison Showcase */}
            <motion.div
              initial={{ opacity: 0, scale: 0.98, y: 30 }}
              whileInView={{ opacity: 1, scale: 1, y: 0 }}
              viewport={{ once: true, margin: "-80px" }}
              transition={{ duration: 0.7, ease: "easeOut" }}
              className="mt-14"
            >
              <InteractiveFacadeShowcase />
            </motion.div>
          </div>
        </section>

        {/* ============ WHY ============ */}
        <section id="why" className="border-b border-border/60 py-16 md:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-14">
              <ArchitecturalRoiCalculator />
            </div>

            <div className="grid lg:grid-cols-2 gap-12">
              <motion.div
                initial={{ opacity: 0, x: -24 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, margin: "-60px" }}
                transition={{ duration: 0.65 }}
              >
                <h2 className="font-display text-3xl md:text-4xl font-semibold tracking-tight">
                  Why homeowners plan here first
                </h2>
                <ul className="mt-6 space-y-4">
                  {[
                    ["Decide with your eyes", "Most renovation regret comes from imagining a look wrong. See it on your actual house before spending a rupee."],
                    ["Know your quantities", "Walk into a paint shop knowing litres, boxes and running feet — with wastage included — instead of guessing."],
                    ["Compare concepts honestly", "Design A vs B with real totals, not vibes. Pick the concept that fits your budget."],
                    ["Take control of quotes", "When contractors quote, you have a line-by-line reference to negotiate against."],
                  ].map(([title, text], i) => (
                    <motion.li
                      key={title}
                      custom={i}
                      variants={fadeUp}
                      initial="hidden"
                      whileInView="visible"
                      viewport={{ once: true }}
                      className="flex gap-3.5"
                    >
                      <span className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                        <ShieldCheck className="h-3 w-3" aria-hidden />
                      </span>
                      <div>
                        <h3 className="text-sm font-semibold">{title}</h3>
                        <p className="mt-1 text-sm text-muted-foreground leading-relaxed">{text}</p>
                      </div>
                    </motion.li>
                  ))}
                </ul>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, x: 24 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, margin: "-60px" }}
                transition={{ duration: 0.65 }}
                className="rounded-2xl border border-border/80 bg-card p-6 md:p-8"
              >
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
              </motion.div>
            </div>
          </div>
        </section>

        {/* ============ ARCHITECTURAL FAQ ============ */}
        <section id="faq" className="border-b border-border/60 py-16 md:py-24 bg-secondary/20">
          <div className="mx-auto max-w-4xl px-4 sm:px-6">
            <ArchitecturalFAQ />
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

        {/* ============ PREMIUM CTA ============ */}
        <section className="py-20 md:py-28 relative overflow-hidden bg-background">
          {/* Background: obsidian card with bronze ambient glow */}
          <div className="absolute inset-6 md:inset-12 rounded-3xl bg-[#0c0d0e] dark:bg-[#0a0b0c] shadow-2xl" />
          <div className="absolute inset-6 md:inset-12 rounded-3xl overflow-hidden">
            <div
              className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[300px] rounded-full"
              style={{
                background: "radial-gradient(ellipse at center, rgba(201,138,88,0.22) 0%, rgba(201,138,88,0.04) 55%, transparent 75%)",
                filter: "blur(48px)",
              }}
              aria-hidden
            />
            <div
              className="absolute bottom-0 right-0 w-[400px] h-[260px] rounded-full"
              style={{
                background: "radial-gradient(ellipse at center, rgba(201,138,88,0.1) 0%, transparent 70%)",
                filter: "blur(60px)",
              }}
              aria-hidden
            />
            {/* subtle grid */}
            <div
              className="absolute inset-0 opacity-[0.03]"
              style={{
                backgroundImage: "linear-gradient(rgba(255,255,255,0.8) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.8) 1px, transparent 1px)",
                backgroundSize: "40px 40px",
              }}
              aria-hidden
            />
          </div>

          <div className="relative mx-auto max-w-3xl px-4 sm:px-6 text-center z-10">
            {/* Top badge */}
            <motion.div
              initial={{ opacity: 0, y: -12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5 }}
              className="inline-flex items-center gap-2 rounded-full border border-[#c98a58]/30 bg-[#c98a58]/10 px-4 py-1.5 text-xs font-mono font-semibold text-[#c98a58] mb-7"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Free to explore — no credit card required
            </motion.div>

            <motion.h2
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1], delay: 0.08 }}
              className="font-display text-4xl md:text-5xl font-semibold tracking-tight text-white leading-[1.1]"
            >
              Your home&rsquo;s next look is{" "}
              <span className="text-[#c98a58] italic font-normal">one photo away</span>
            </motion.h2>

            <motion.p
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: 0.14 }}
              className="mt-4 text-base text-zinc-400 leading-relaxed max-w-xl mx-auto"
            >
              Upload a photo. The AI maps every surface, generates renovation concepts for your ACTUAL house,
              and produces a material-and-cost plan — in minutes.
            </motion.p>

            {/* Trust chips */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: 0.2 }}
              className="mt-7 flex flex-wrap justify-center gap-3"
            >
              {[
                { icon: Lock, text: "Photos stay private" },
                { icon: MapPin, text: "Indian market rates" },
                { icon: Clock, text: "15-min full plan" },
              ].map(({ icon: Icon, text }) => (
                <span
                  key={text}
                  className="inline-flex items-center gap-1.5 text-xs text-zinc-400 border border-white/10 bg-white/5 rounded-full px-3.5 py-1.5"
                >
                  <Icon className="h-3.5 w-3.5 text-[#c98a58]" />
                  {text}
                </span>
              ))}
            </motion.div>

            {/* CTA buttons */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.55, delay: 0.26 }}
              className="mt-9 flex flex-col sm:flex-row justify-center gap-3"
            >
              <Button
                size="lg"
                className="h-13 px-9 text-base font-semibold rounded-xl shadow-lg hover:shadow-xl transition-all duration-300"
                style={{ background: "linear-gradient(135deg, #c98a58 0%, #b87340 100%)", color: "#0c0d0e" }}
                onClick={() => navigate({ name: "auth", mode: "register" })}
              >
                Start Your Renovation
                <ArrowRight className="h-4 w-4 ml-1.5" />
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="h-13 px-9 text-base rounded-xl border-white/20 bg-white/5 text-white hover:bg-white/10 hover:border-white/30 transition-all"
                onClick={exploreDemo}
                disabled={demoLoading}
              >
                {demoLoading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
                Explore Demo Project
              </Button>
            </motion.div>
          </div>
        </section>
      </main>

      {/* ============ FOOTER ============ */}
      <footer className="border-t border-border bg-card dark:bg-[#0f1011]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-14">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-10 md:gap-6">
            {/* Brand column */}
            <div className="col-span-2 md:col-span-1">
              <a href="#/" className="flex items-center gap-2.5 mb-4">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <Home className="h-4 w-4" aria-hidden />
                </span>
                <span className="font-display text-base font-semibold tracking-tight">RenoVision<span className="text-primary"> AI</span></span>
              </a>
              <p className="text-xs text-muted-foreground leading-relaxed max-w-[200px]">
                AI-powered exterior renovation planning for Indian homeowners. See it before you build it.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                {[
                  { icon: ShieldCheck, text: "Private by default" },
                  { icon: MapPin, text: "Indian rates" },
                ].map(({ icon: Icon, text }) => (
                  <span
                    key={text}
                    className="inline-flex items-center gap-1 text-[11px] text-muted-foreground border border-border/60 rounded-full px-2.5 py-1"
                  >
                    <Icon className="h-3 w-3 text-primary" />
                    {text}
                  </span>
                ))}
              </div>
            </div>

            {/* Link columns */}
            {Object.entries(FOOTER_LINKS).map(([heading, links]) => (
              <div key={heading}>
                <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground/70 mb-4">{heading}</p>
                <ul className="space-y-2.5">
                  {links.map((link) => (
                    <li key={link}>
                      <a
                        href="#/"
                        className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                      >
                        {link}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {/* Bottom bar */}
          <div className="mt-10 pt-6 border-t border-border/60 flex flex-col sm:flex-row items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              &copy; {new Date().getFullYear()} RenoVision AI. All rights reserved.
            </p>
            <p className="text-xs text-muted-foreground text-center sm:text-right max-w-md">
              Cost estimates are advisory. Measurements are visual approximations, not architectural drawings.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
