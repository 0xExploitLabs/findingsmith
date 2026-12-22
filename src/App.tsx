import { lazy, Suspense, useEffect } from "react";
import { requestPersistence } from "./data/db";
import { isLocal } from "./data/localMode";
import { LocalFrame } from "./features/local/LocalFrame";
import { Projects } from "./features/projects/Projects";
import { href, useRoute } from "./state/router";
import { ErrorBoundary } from "./ui/ErrorBoundary";
import { Toaster } from "./ui/toast";

/** Fetches the landing page's code. It carries its motion (GSAP and Lenis): a project opens without it. */
export const loadHome = () => import("./features/home/Home");
const Home = lazy(loadHome);

// The writing screens carry the Markdown editor: the landing page loads without them.
const Workspace = lazy(() =>
  import("./features/workspace/Workspace").then((m) => ({ default: m.Workspace })),
);

export function App() {
  const route = useRoute();
  useEffect(() => {
    void requestPersistence();
  }, []);
  const screen = (
    <>
      <ErrorBoundary at={href(route)}>
        {route.name === "home" && !isLocal ? (
          <Suspense fallback={null}>
            <Home />
          </Suspense>
        ) : route.name === "home" || route.name === "projects" ? (
          <Projects />
        ) : (
          <Suspense fallback={null}>
            <Workspace key={route.projectId} route={route} />
          </Suspense>
        )}
      </ErrorBoundary>
      <Toaster />
    </>
  );
  return isLocal ? <LocalFrame>{screen}</LocalFrame> : screen;
}
