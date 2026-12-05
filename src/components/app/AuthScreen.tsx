"use client";

// AuthScreen — Startup split-screen authentication studio.
// Left pane showcases Vanta NET architectural mesh + live renovation preview;
// Right pane hosts scrypt-backed login & account creation with GSAP entrance.

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { useAppStore } from "@/lib/client/store";
import { api, ApiError } from "@/lib/client/api";
import type { AuthUserDTO } from "@/lib/client/types";
import { VantaBackdrop } from "@/components/VantaBackdrop";
import { BeforeAfterSlider } from "@/components/app/BeforeAfterSlider";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Home, Loader2, Lock, Mail, User as UserIcon, ArrowLeft, CheckCircle2 } from "lucide-react";

export function AuthScreen() {
  const { navigate, setUser } = useAppStore();
  const [mode, setMode] = useState<"login" | "register">(
    typeof window !== "undefined" && window.location.hash.includes("register") ? "register" : "login"
  );
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const ctx = gsap.context(() => {
      gsap.from(el, {
        y: 18,
        opacity: 0,
        duration: 0.55,
        ease: "power3.out",
        clearProps: "transform,opacity",
      });
    }, el);

    return () => ctx.revert();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    const fe: Record<string, string> = {};
    if (mode === "register" && !name.trim()) fe.name = "Please tell us your name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fe.email = "Enter a valid email address.";
    if (password.length < 8) fe.password = "Password must be at least 8 characters.";
    else if (mode === "register" && !/[0-9]/.test(password)) fe.password = "Include at least one number.";
    if (Object.keys(fe).length) {
      setFieldErrors(fe);
      return;
    }

    setLoading(true);
    try {
      const path = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const res = await api.post<{ user: AuthUserDTO }>(path, {
        ...(mode === "register" ? { name: name.trim() } : {}),
        email: email.trim().toLowerCase(),
        password,
      });
      setUser(res.user);
      navigate({ name: "dashboard" });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (Array.isArray(err.details)) {
          const serverErrors: Record<string, string> = {};
          for (const d of err.details as Array<{ path: string; message: string }>) {
            serverErrors[d.path] = d.message;
          }
          setFieldErrors(serverErrors);
        }
      } else {
        setError("Something went wrong. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-background">
      {/* Left: Obsidian Architectural Studio Showcase */}
      <aside className="hidden lg:flex lg:col-span-6 relative bg-[#08090b] text-white flex-col justify-between p-10 overflow-hidden border-r border-stone-800">
        <VantaBackdrop variant="net" forceDark className="absolute inset-0 w-full h-full opacity-75" />
        <div
          className="absolute inset-0 pointer-events-none bg-gradient-to-t from-[#08090b] via-[#08090b]/45 to-[#08090b]/75"
          aria-hidden
        />

        <div className="relative z-10 flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate({ name: "landing" })}
            className="flex items-center gap-2.5 text-left"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#e08b52] text-[#08090b]">
              <Home className="h-4 w-4" aria-hidden />
            </span>
            <span className="font-display text-lg font-semibold tracking-tight text-white">
              RenoVision<span className="text-[#e08b52]"> AI</span>
            </span>
          </button>
          <span className="text-xs font-mono text-stone-400">Exterior Studio Workspace</span>
        </div>

        <div className="relative z-10 my-auto py-8 max-w-lg mx-auto w-full">
          <div className="rounded-2xl border border-stone-800 bg-stone-950/80 p-2.5 shadow-2xl backdrop-blur-md">
            <BeforeAfterSlider
              beforeSrc="/demo/before.jpg"
              afterSrc="/demo/after.png"
              beforeLabel="Original Photo"
              afterLabel="Renovation Concept"
              className="aspect-[16/10]"
              rounded="rounded-xl"
            />
          </div>

          <h2 className="mt-7 font-display text-2xl xl:text-3xl font-semibold tracking-tight text-white">
            Visualize real building materials on your house before hiring a contractor
          </h2>

          <ul className="mt-4 space-y-2.5 text-sm text-stone-300">
            {[
              "Segment walls, openings, and balconies with vertex precision",
              "Compare Design A vs Design B with live INR quantity takeoffs",
              "Export itemized PDF dossiers ready for supplier quotes",
            ].map((item) => (
              <li key={item} className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-[#e08b52] shrink-0" aria-hidden />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative z-10 text-xs text-stone-500">
          Passwords are hashed with scrypt. Your photos and designs stay private to your workspace.
        </p>
      </aside>

      {/* Right: Auth Form Panel */}
      <div className="lg:col-span-6 flex flex-col min-h-screen">
        <header className="px-4 sm:px-8 h-16 flex items-center justify-between border-b border-border/60">
          <button
            type="button"
            onClick={() => navigate({ name: "landing" })}
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            <span>Back to overview</span>
          </button>
          <ThemeToggle />
        </header>

        <main className="flex-1 grid place-items-center px-4 sm:px-8 py-10">
          <div ref={cardRef} className="w-full max-w-md">
            <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-sm">
              {/* Segmented Auth Mode Toggle */}
              <div className="grid grid-cols-2 rounded-xl bg-secondary p-1 mb-6" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "login"}
                  onClick={() => {
                    setMode("login");
                    setError(null);
                    setFieldErrors({});
                  }}
                  className={`rounded-lg py-2 text-sm font-medium transition-colors ${
                    mode === "login"
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "register"}
                  onClick={() => {
                    setMode("register");
                    setError(null);
                    setFieldErrors({});
                  }}
                  className={`rounded-lg py-2 text-sm font-medium transition-colors ${
                    mode === "register"
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Create account
                </button>
              </div>

              <h1 className="font-display text-2xl font-semibold tracking-tight">
                {mode === "login" ? "Open your renovation studio" : "Start your first project"}
              </h1>
              <p className="mt-1.5 text-sm text-muted-foreground">
                {mode === "login"
                  ? "Sign in to access saved designs, region maps, and cost estimates."
                  : "Create an account to upload exterior photos and save renovation plans."}
              </p>

              <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
                {mode === "register" ? (
                  <div className="space-y-1.5">
                    <Label htmlFor="name">Your name</Label>
                    <div className="relative">
                      <UserIcon
                        className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"
                        aria-hidden
                      />
                      <Input
                        id="name"
                        className="pl-9"
                        placeholder="Priya Sharma"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        autoComplete="name"
                        aria-invalid={Boolean(fieldErrors.name)}
                      />
                    </div>
                    {fieldErrors.name ? (
                      <p className="text-xs text-destructive" role="alert">
                        {fieldErrors.name}
                      </p>
                    ) : null}
                  </div>
                ) : null}

                <div className="space-y-1.5">
                  <Label htmlFor="email">Email</Label>
                  <div className="relative">
                    <Mail
                      className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"
                      aria-hidden
                    />
                    <Input
                      id="email"
                      type="email"
                      className="pl-9"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="email"
                      aria-invalid={Boolean(fieldErrors.email)}
                    />
                  </div>
                  {fieldErrors.email ? (
                    <p className="text-xs text-destructive" role="alert">
                      {fieldErrors.email}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="password">Password</Label>
                  <div className="relative">
                    <Lock
                      className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"
                      aria-hidden
                    />
                    <Input
                      id="password"
                      type="password"
                      className="pl-9"
                      placeholder={mode === "register" ? "8+ characters with a number" : "Your password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete={mode === "login" ? "current-password" : "new-password"}
                      aria-invalid={Boolean(fieldErrors.password)}
                    />
                  </div>
                  {fieldErrors.password ? (
                    <p className="text-xs text-destructive" role="alert">
                      {fieldErrors.password}
                    </p>
                  ) : null}
                </div>

                {error ? (
                  <p className="text-sm text-destructive bg-destructive/10 rounded-lg px-3 py-2" role="alert">
                    {error}
                  </p>
                ) : null}

                <Button type="submit" className="w-full h-11 rounded-xl" disabled={loading}>
                  {loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden /> : null}
                  {mode === "login" ? "Sign in to workspace" : "Create account"}
                </Button>
              </form>
            </div>
          </div>
        </main>

        <footer className="border-t border-border/70 py-4 text-center text-xs text-muted-foreground px-4">
          Estimates are advisory. Verify with local suppliers and contractors.
        </footer>
      </div>
    </div>
  );
}
