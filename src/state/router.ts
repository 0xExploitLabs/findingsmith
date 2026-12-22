import { useSyncExternalStore } from "react";

/**
 * A project's three places: its findings at a glance, what the report says
 * about the engagement, and the PDF.
 */
export type ProjectView = "overview" | "details" | "report";

export type Route =
  | { name: "home" }
  | { name: "projects" }
  | { name: "project"; projectId: string; view: ProjectView }
  | { name: "finding"; projectId: string; findingId: string };

function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  if (parts[0] === "p" && parts[1]) {
    if (parts[2] === "f" && parts[3])
      return { name: "finding", projectId: parts[1], findingId: parts[3] };
    return {
      name: "project",
      projectId: parts[1],
      view: parts[2] === "report" || parts[2] === "details" ? parts[2] : "overview",
    };
  }
  if (parts[0] === "projects") return { name: "projects" };
  return { name: "home" };
}

export function href(route: Route): string {
  switch (route.name) {
    case "home":
      return "#/";
    case "projects":
      return "#/projects";
    case "project":
      return `#/p/${route.projectId}${route.view === "overview" ? "" : `/${route.view}`}`;
    case "finding":
      return `#/p/${route.projectId}/f/${route.findingId}`;
  }
}

export function navigate(route: Route, replace = false): void {
  const target = href(route);
  if (replace) history.replaceState(null, "", target);
  else history.pushState(null, "", target);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

const subscribe = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};

/** Where the address points right now. */
export const currentRoute = (): Route => parseHash(location.hash);

/** Drawn ahead of time, in Node, the site has no address: its one page is the landing page. */
const hash = () => (typeof location === "undefined" ? "" : location.hash);

export function useRoute(): Route {
  // The same while the app attaches to the site's HTML as after: main.tsx
  // attaches only where the address leads to the page the HTML holds.
  return parseHash(useSyncExternalStore(subscribe, hash, hash));
}
