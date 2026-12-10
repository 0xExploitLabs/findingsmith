import { useSyncExternalStore } from "react";

export type Scheme = "dark" | "light";
const KEY = "debrief-scheme";
const listeners = new Set<() => void>();

/** The colour of the browser bar on phones in each theme. index.html sets the same before the app loads. */
const BAR: Record<Scheme, string> = { light: "#f8f8fa", dark: "#0c0c10" };

export function getScheme(): Scheme {
  return document.documentElement.dataset.scheme === "light" ? "light" : "dark";
}

export function setScheme(scheme: Scheme): void {
  document.documentElement.dataset.scheme = scheme;
  document.getElementById("bar")?.setAttribute("content", BAR[scheme]);
  try {
    localStorage.setItem(KEY, scheme);
  } catch {
    // Storage blocked: the choice still holds for this session.
  }
  for (const l of listeners) l();
}

export function useScheme(): Scheme {
  return useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, getScheme);
}
