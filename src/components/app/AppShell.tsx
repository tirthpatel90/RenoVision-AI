"use client";

// AppShell — SPA router (hash-based) + auth bootstrap.
// Views: landing → auth → dashboard → project workspace.
// Strategy: render LandingPage immediately (optimistic), then swap once
// the session resolves — no blocking spinner on cold load.

import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAppStore } from "@/lib/client/store";
import { api } from "@/lib/client/api";
import type { AuthUserDTO } from "@/lib/client/types";
import { LandingPage } from "./LandingPage";
import { AuthScreen } from "./AuthScreen";
import { Dashboard } from "./Dashboard";
import { ProjectWorkspace } from "./project/ProjectWorkspace";
import { SmoothScrollProvider } from "@/components/SmoothScrollProvider";

export function AppShell() {
  const { route, user, userLoaded, setUser, setUserLoaded, syncFromHash } = useAppStore();
  const queryClient = useQueryClient();

  useEffect(() => {
    syncFromHash();
  }, [syncFromHash]);

  // bootstrap session — intentionally NOT awaited for render
  useQuery({
    queryKey: ["session"],
    queryFn: async () => {
      const res = await api.get<{ user: AuthUserDTO | null }>("/api/auth/me");
      setUser(res.user);
      setUserLoaded(true);
      return res.user;
    },
    staleTime: Infinity,
    retry: false,
  });

  // route guards — only kick in once session is definitely known
  useEffect(() => {
    if (!userLoaded) return; // never redirect before we know the user state
    if (!user && (route.name === "dashboard" || route.name === "project")) {
      // Unauthenticated user trying to reach a protected page — send to auth
      window.location.hash = "/auth";
    }
    // Authenticated user on auth page — send to dashboard
    if (user && route.name === "auth") {
      window.location.hash = "/dashboard";
    }
  }, [user, userLoaded, route]);

  const logout = async () => {
    await api.post("/api/auth/logout");
    setUser(null);
    queryClient.clear();
    // Reset hash to landing so stale #/dashboard in browser history can't cause auto-redirect
    window.location.hash = "/";
    useAppStore.getState().syncFromHash();
  };

  // If the user is trying to reach a protected page and we don't know the session
  // yet, show nothing (flash avoidance). For all other routes, render immediately.
  const needsAuth = route.name === "dashboard" || route.name === "project";
  if (needsAuth && !userLoaded) {
    // Tiny skeleton — not a full blocking screen
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="h-2 w-48 rounded-full bg-muted animate-pulse" />
      </div>
    );
  }

  const content = (() => {
    switch (route.name) {
      case "landing":
        return <LandingPage />;
      case "auth":
        return user ? <Dashboard onLogout={logout} /> : <AuthScreen />;
      case "dashboard":
        return user ? <Dashboard onLogout={logout} /> : <AuthScreen />;
      case "project":
        return user ? (
          <ProjectWorkspace onLogout={logout} projectId={route.projectId} initialStep={route.step} />
        ) : (
          <AuthScreen />
        );
      default:
        return <LandingPage />;
    }
  })();

  return <SmoothScrollProvider>{content}</SmoothScrollProvider>;
}
