"use client";

// Client state: session user + hash router (only `/` is externally visible,
// so the SPA navigates via location.hash — back/forward buttons work).

import { create } from "zustand";
import type { AuthUserDTO } from "./types";

export type Route =
  | { name: "landing" }
  | { name: "auth"; mode?: "login" | "register" }
  | { name: "dashboard" }
  | { name: "project"; projectId: string; step?: string };

function parseHash(): Route {
  if (typeof window === "undefined") return { name: "landing" };
  const hash = window.location.hash.replace(/^#/, "");
  if (hash === "" || hash === "/") return { name: "landing" };
  if (hash.startsWith("/auth")) {
    const mode = hash.includes("register") ? "register" : "login";
    return { name: "auth", mode };
  }
  if (hash.startsWith("/dashboard")) return { name: "dashboard" };
  const m = hash.match(/^\/project\/([^/]+)(?:\/(\w+))?/);
  if (m) return { name: "project", projectId: m[1], step: m[2] };
  return { name: "landing" };
}

export function routeToHash(route: Route): string {
  switch (route.name) {
    case "landing":
      return "#/";
    case "auth":
      return `#/auth${route.mode === "register" ? "?mode=register" : ""}`;
    case "dashboard":
      return "#/dashboard";
    case "project":
      return `#/project/${route.projectId}${route.step ? `/${route.step}` : ""}`;
  }
}

interface AppState {
  user: AuthUserDTO | null;
  userLoaded: boolean;
  route: Route;
  setUser: (user: AuthUserDTO | null) => void;
  setUserLoaded: (loaded: boolean) => void;
  navigate: (route: Route) => void;
  syncFromHash: () => void;
}

export const useAppStore = create<AppState>((set) => ({
  user: null,
  userLoaded: false,
  route: { name: "landing" },
  setUser: (user) => set({ user }),
  setUserLoaded: (userLoaded) => set({ userLoaded }),
  navigate: (route) => {
    if (typeof window !== "undefined") {
      window.location.hash = routeToHash(route).slice(1);
    }
    set({ route });
  },
  syncFromHash: () => set({ route: parseHash() }),
}));

if (typeof window !== "undefined") {
  window.addEventListener("hashchange", () => {
    useAppStore.getState().syncFromHash();
  });
}
