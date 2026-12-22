import { useSyncExternalStore } from "react";

export type Scheme = "dark" | "light";
const KEY = "debrief-scheme";
const listeners = new Set<() => void>();

/** The colour of the browser bar on phones in each theme. index.html sets the same before the app loads. */
const BAR: Record<Scheme, string> = { light: "#f8f8fa", dark: "#0c0c10" };

function getScheme(): Scheme {
  return document.documentElement.dataset.scheme === "light" ? "light" : "dark";
}

/** The theme the site's HTML is written in, before index.html has read the visitor's choice. */
const htmlScheme = (): Scheme => "light";

/** Keeps the choice for the next load. It changes nothing on screen. */
export function rememberScheme(scheme: Scheme): void {
  try {
    localStorage.setItem(KEY, scheme);
  } catch {
    // Storage blocked: the choice still holds for this session.
  }
}

/** Shows a theme and keeps it as the choice. */
export function setScheme(scheme: Scheme): void {
  document.documentElement.dataset.scheme = scheme;
  document.getElementById("bar")?.setAttribute("content", BAR[scheme]);
  rememberScheme(scheme);
  for (const l of listeners) l();
}

export function useScheme(): Scheme {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    getScheme,
    htmlScheme,
  );
}
