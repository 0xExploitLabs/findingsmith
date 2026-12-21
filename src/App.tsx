import { lazy, Suspense, useEffect } from "react";
import { requestPersistence } from "./data/db";
import { Home } from "./features/home/Home";
import { Projects } from "./features/projects/Projects";
import { useRoute } from "./state/router";
import { Toaster } from "./ui/toast";

// The writing screens carry the Markdown editor: the landing page loads without them.
const Workspace = lazy(() =>
  import("./features/workspace/Workspace").then((m) => ({ default: m.Workspace })),
);

export function App() {
  const route = useRoute();
  useEffect(() => {
    void requestPersistence();
  }, []);
  return (
    <>
      {route.name === "home" ? (
        <Home />
      ) : route.name === "projects" ? (
        <Projects />
      ) : (
        <Suspense fallback={null}>
          <Workspace key={route.projectId} route={route} />
        </Suspense>
      )}
      <Toaster />
    </>
  );
}
