import { lazy, memo, Suspense, useEffect, useRef } from "react";
import { APP_NAME } from "../../brand";
import { repeatEarlyPress } from "../../state/landing";
import { SiteShell } from "../projects/SiteShell";
import { useProjectActions, useProjects } from "../projects/shared";
import { Hero } from "./Hero";
import { useScrollRefresh } from "./motion";
import { Recent } from "./Recent";

// Below the first screen, with the library and the Markdown renderer: loaded after it.
const Tour = lazy(() => import("./Tour"));

/**
 * The tour, and the room held for it while its code loads. Drawn once per
 * `onNewProject`: the page around it is drawn again when the saved projects
 * have been read, and a tour that was in the site's HTML and still waits for
 * its code would be thrown away and drawn from nothing.
 */
const TourSlot = memo(function TourSlot({ onNewProject }: { onNewProject: () => void }) {
  return (
    // Holds a screen's height while it loads, so the footer is not pulled up into view.
    <Suspense fallback={<div className="h-svh" />}>
      <Tour onNewProject={onNewProject} />
    </Suspense>
  );
});

/** The landing page: what the tool is, the app itself, your latest work, then the tour. */
export default function Home() {
  const { rows } = useProjects();
  const actions = useProjectActions();

  const page = useRef<HTMLDivElement>(null);
  useScrollRefresh(page);

  useEffect(() => {
    document.title = `${APP_NAME} - pentest report writer`;
  }, []);

  // A button of the page pressed before the app had attached to it is pressed
  // now: a moment on, when the buttons are this visitor's (their theme, their keys).
  useEffect(() => {
    const soon = setTimeout(repeatEarlyPress);
    return () => clearTimeout(soon);
  }, []);

  return (
    <SiteShell current="home" projectCount={rows?.length ?? null} onNewProject={actions.create}>
      <div ref={page} className="contents">
        <Hero onNewProject={actions.create} onImport={actions.pickFile} />
        {rows && rows.length > 0 ? <Recent rows={rows} /> : null}
        <TourSlot onNewProject={actions.create} />
      </div>
      {actions.parts}
    </SiteShell>
  );
}
