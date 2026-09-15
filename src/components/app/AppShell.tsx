"use client";

// AppShell — SPA router (hash-based) + auth bootstrap.
// Views: landing → auth → dashboard → project workspace.

import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAppStore } from "@/lib/client/store";
import { api } from "@/lib/client/api";
import type { AuthUserDTO } from "@/lib/client/types";
import { LandingPage } from "./LandingPage";
import { AuthScreen } from "./AuthScreen";
import { Dashboard } from "./Dashboard";
import { ProjectWorkspace } from "./project/ProjectWorkspace";
import { Loader2 } from "lucide-react";

export function AppShell() {
  const { route, user, userLoaded, setUser, setUserLoaded, syncFromHash } = useAppStore();
  const queryClient = useQueryClient();

  useEffect(() => {
    syncFromHash();
  }, [syncFromHash]);

  // bootstrap session
  const { isLoading } = useQuery({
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

  // route guards
  useEffect(() => {
    if (!userLoaded) return;
    if (user && (route.name === "landing" || route.name === "auth")) {
      // signed-in users skip the marketing page
      if (route.name === "landing" || (route.name === "auth" && !window.location.hash.includes("?redirect"))) {
        // keep landing accessible for signed-in users (they may want demo logout)
      }
    }
    if (!user && (route.name === "dashboard" || route.name === "project")) {
      window.location.hash = "/auth";
    }
  }, [user, userLoaded, route]);

  const logout = async () => {
    await api.post("/api/auth/logout");
    setUser(null);
    queryClient.clear();
    window.location.hash = "/";
    useAppStore.getState().syncFromHash();
  };

  if (!userLoaded || isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background" role="status" aria-label="Loading application">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <Loader2 className="h-7 w-7 animate-spin text-primary" aria-hidden />
          <p className="text-sm">Preparing your renovation studio…</p>
        </div>
      </div>
    );
  }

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
}
