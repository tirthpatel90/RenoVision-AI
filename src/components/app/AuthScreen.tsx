"use client";

// Authentication screen — sign in / create account with real validation
// (server-side is authoritative; client shows friendly errors).

import { useState } from "react";
import { useAppStore } from "@/lib/client/store";
import { api, ApiError } from "@/lib/client/api";
import type { AuthUserDTO } from "@/lib/client/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Home, Loader2, Lock, Mail, User as UserIcon } from "lucide-react";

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

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    // client-side pre-validation (server re-validates everything)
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
          const fe: Record<string, string> = {};
          for (const d of err.details as Array<{ path: string; message: string }>) {
            fe[d.path] = d.message;
          }
          setFieldErrors(fe);
        }
      } else {
        setError("Something went wrong. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="border-b border-border/70">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 h-16 flex items-center">
          <a href="#/" className="flex items-center gap-2.5" aria-label="Back to RenoVision AI home">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Home className="h-4.5 w-4.5" aria-hidden />
            </span>
            <span className="font-display text-lg font-semibold">RenoVision<span className="text-primary"> AI</span></span>
          </a>
        </div>
      </header>

      <main className="flex-1 grid place-items-center px-4 py-10">
        <div className="w-full max-w-md">
          <div className="rounded-2xl border border-border bg-card p-8 shadow-sm">
            <h1 className="font-display text-2xl font-semibold tracking-tight">
              {mode === "login" ? "Welcome back" : "Create your account"}
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {mode === "login"
                ? "Sign in to continue planning your renovation."
                : "Start visualizing and costing your home renovation."}
            </p>

            <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
              {mode === "register" ? (
                <div className="space-y-1.5">
                  <Label htmlFor="name">Your name</Label>
                  <div className="relative">
                    <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" aria-hidden />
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
                  {fieldErrors.name ? <p className="text-xs text-destructive" role="alert">{fieldErrors.name}</p> : null}
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" aria-hidden />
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
                {fieldErrors.email ? <p className="text-xs text-destructive" role="alert">{fieldErrors.email}</p> : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" aria-hidden />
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
                {fieldErrors.password ? <p className="text-xs text-destructive" role="alert">{fieldErrors.password}</p> : null}
              </div>

              {error ? (
                <p className="text-sm text-destructive bg-destructive/10 rounded-md px-3 py-2" role="alert">
                  {error}
                </p>
              ) : null}

              <Button type="submit" className="w-full h-11" disabled={loading}>
                {loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden /> : null}
                {mode === "login" ? "Sign in" : "Create account"}
              </Button>
            </form>

            <p className="mt-5 text-sm text-center text-muted-foreground">
              {mode === "login" ? "New to RenoVision? " : "Already have an account? "}
              <button
                type="button"
                className="font-medium text-primary hover:underline"
                onClick={() => {
                  setMode(mode === "login" ? "register" : "login");
                  setError(null);
                  setFieldErrors({});
                }}
              >
                {mode === "login" ? "Create an account" : "Sign in"}
              </button>
            </p>
          </div>

          <p className="mt-4 text-center text-xs text-muted-foreground">
            Passwords are hashed with scrypt — we never store them in plain text.
          </p>
        </div>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto max-w-6xl px-4 py-4 text-center text-xs text-muted-foreground">
          Estimates are advisory. Verify with local suppliers and contractors.
        </div>
      </footer>
    </div>
  );
}
