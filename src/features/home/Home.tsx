import { lazy, Suspense, useEffect, useRef } from "react";
import { APP_NAME } from "../../brand";
import { SiteShell } from "../projects/SiteShell";
import { useProjectActions, useProjects } from "../projects/shared";
import { Hero } from "./Hero";
import { useScrollRefresh } from "./motion";
import { Recent } from "./Recent";

// Below the first screen, with the library and the Markdown renderer: loaded after it.
const Tour = lazy(() => import("./Tour"));

/** The landing page: what the tool is, the app itself, your latest work, then the tour. */
export default function Home() {
  const { rows } = useProjects();
  const actions = useProjectActions();

  const page = useRef<HTMLDivElement>(null);
  useScrollRefresh(page);

  useEffect(() => {
    document.title = `${APP_NAME} - pentest report writer`;
  }, []);

  return (
    <SiteShell current="home" projectCount={rows?.length ?? null} onNewProject={actions.create}>
      <div ref={page} className="contents">
        <Hero onNewProject={actions.create} onImport={actions.pickFile} />
        {rows && rows.length > 0 ? <Recent rows={rows} /> : null}
        {/* Holds a screen's height while it loads, so the footer is not pulled up into view. */}
        <Suspense fallback={<div className="h-svh" />}>
          <Tour onNewProject={actions.create} />
        </Suspense>
      </div>
      {actions.parts}
    </SiteShell>
  );
}
