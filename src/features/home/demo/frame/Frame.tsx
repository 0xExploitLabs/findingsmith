import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import "../../../../app.css";
import "./frame.css";
import * as db from "../../../../data/db";
import { findingRef } from "../../../../domain/numbering";
import { compareFindings } from "../../../../domain/severity";
import type { Finding, Project } from "../../../../domain/types";
import { href, navigate, type Route, useRoute } from "../../../../state/router";
import { type Scheme, setScheme } from "../../../../state/scheme";
import { openRail } from "../../../../ui/Rail";
import { Toaster, toast } from "../../../../ui/toast";
import { useEvent } from "../../../../ui/useEvent";
import { Workspace } from "../../../workspace/Workspace";
import { announce, type DemoFrame, type DemoHost } from "../protocol";
import { DEMO_FIRST, DEMO_PROJECT_ID, sampleProject } from "../sampleProject";
import { useStayInside } from "./guards";
import { PrintedPage } from "./PrintedPage";
import { lift, press } from "./pointer";
import { buildScript, WRITING } from "./script";
import { createStage, Lost } from "./stage";

/*
 * The demo's frame: the app's own workspace on the sample project, with the
 * four things a demo adds. Its storage is in memory (see memory.ts). It keeps
 * the visitor inside the one report. It can play a script on the app. And it
 * shows a finding's printed page in place of the PDF preview, which is too
 * heavy to load here.
 */

type Inside = Extract<Route, { projectId: string }>;
const START: Inside = { name: "finding", projectId: DEMO_PROJECT_ID, findingId: DEMO_FIRST };

/** How long the printed page takes to leave, as its stylesheet has it. */
const SHEET_LEAVE = 180;

interface Sheet {
  project: Project;
  finding: Finding;
  reference: string;
  leaving: boolean;
}

const settled = () => new Promise((resolve) => setTimeout(resolve));

async function seed(): Promise<void> {
  const { project, findings } = sampleProject();
  await db.putProjectBundle(project, findings, []);
}

/** Empties the demo's storage and the choices the app keeps, and puts the sample project back. */
async function reseed(): Promise<void> {
  for (const project of await db.listProjects()) await db.deleteProject(project.id);
  for (const entry of await db.listLibraryEntries()) await db.deleteLibraryEntry(entry.id);
  localStorage.clear();
  openRail();
  await seed();
}

/** What the printed page shows for a place in the report: its finding, or the report's first. */
async function printedPage(at: Inside): Promise<Sheet | null> {
  // The app writes its edits when the page is hidden: asked to now, the stored finding is current.
  window.dispatchEvent(new Event("pagehide"));
  await settled();
  const [project, findings] = await Promise.all([
    db.getProject(at.projectId),
    db.listFindings(at.projectId),
  ]);
  const finding =
    (at.name === "finding" ? findings.find((f) => f.id === at.findingId) : undefined) ??
    [...findings].sort(compareFindings)[0];
  if (!project || !finding) return null;
  const reference = findingRef(project.idPrefix, finding.number);
  return { project, finding, reference, leaving: false };
}

const pageScheme = (): Scheme =>
  window.parent.document.documentElement.dataset.scheme === "dark" ? "dark" : "light";

function Frame() {
  const route = useRoute();
  /** Counts the clean starts: each one opens the workspace anew. */
  const [run, setRun] = useState(0);
  const [open, setOpen] = useState(true);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const host = useRef<DemoHost | null>(null);
  const script = useRef<gsap.core.Timeline | null>(null);
  const stage = useRef<ReturnType<typeof createStage> | null>(null);
  /** The last place inside the report, which the demo goes back to. */
  const inside = useRef<Inside>(START);
  /** Whether the sample project is as it was seeded. */
  const clean = useRef(true);
  const pressed = useRef<Element | null>(null);
  /** Whether the script has the app, and which start of it is the current one. */
  const playing = useRef(false);
  const turn = useRef(0);
  /** Whether the page has the script paused: off screen, or in a hidden tab. */
  const held = useRef(false);

  const leaveSheet = useEvent(() => {
    setSheet((s) => (s ? { ...s, leaving: true } : s));
    setTimeout(() => setSheet(null), SHEET_LEAVE);
  });

  /** Says that something is outside the demo, with the way to it. */
  const outside = useEvent((message: string) => {
    if (playing.current) return;
    toast(message, "ok", { label: "New project", run: () => host.current?.newProject() });
  });

  /** Ends the script, if one is playing or about to. */
  const halt = () => {
    turn.current++;
    script.current?.kill();
    script.current = null;
    stage.current?.remove();
    stage.current = null;
    document.documentElement.classList.remove(WRITING);
  };

  /** Stops the script where it is: the app is the visitor's. */
  const stop = useEvent(() => {
    halt();
    document.body.inert = false;
    if (!playing.current) return;
    playing.current = false;
    host.current?.state("yours");
  });

  /** Back to the sample project as seeded, on its first finding, in the page's theme. */
  const restart = useEvent(async () => {
    setScheme(pageScheme());
    if (sheet) leaveSheet();
    if (clean.current && href(route) === href(START)) return;
    if (!clean.current) {
      flushSync(() => setOpen(false));
      // The workspace writes what it still held as it closes: wait for that, then replace it.
      await settled();
      await reseed();
    }
    clean.current = true;
    inside.current = START;
    navigate(START, true);
    flushSync(() => {
      setRun((n) => n + 1);
      setOpen(true);
    });
    await drawn();
  });

  const play = useEvent(async (loop: boolean) => {
    halt();
    const mine = turn.current;
    playing.current = true;
    // Nothing in the app can take the focus or be announced while the script runs it.
    document.body.inert = true;
    host.current?.state("playing");
    await restart();
    if (mine !== turn.current) return;
    clean.current = false;
    stage.current = createStage();
    const timeline = buildScript(stage.current, (error) => {
      // The app was not where the script expected it: hand it over rather than act on a guess.
      if (!(error instanceof Lost)) reportError(error);
      stop();
    });
    script.current = timeline;
    timeline.eventCallback("onComplete", () => {
      if (loop) void play(true);
      else void restart().then(stop);
    });
    timeline.paused(held.current);
  });

  // The frame's side of the protocol, handed to the page once the app is drawn.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, with callbacks that keep their identity
  useEffect(() => {
    const frame: DemoFrame = {
      connect: (to) => {
        host.current = to;
      },
      play: (loop) => void play(loop),
      hold: (hold) => {
        held.current = hold;
        script.current?.paused(hold);
      },
      takeOver: stop,
      press: (x, y) => {
        stop();
        clean.current = false;
        pressed.current = press(x, y);
      },
      lift: (x, y) => {
        lift(x, y, pressed.current);
        pressed.current = null;
      },
    };
    void drawn().then(() => announce(frame));
  }, []);

  // What the visitor does in the app restarts the page's idle clock.
  useEffect(() => {
    let last = 0;
    const onInput = (e: Event) => {
      if (!e.isTrusted) return;
      clean.current = false;
      if (e.timeStamp - last < 1000) return;
      last = e.timeStamp;
      host.current?.activity();
    };
    const events = ["pointerdown", "keydown", "wheel", "input"] as const;
    for (const name of events) document.addEventListener(name, onInput, true);
    return () => {
      for (const name of events) document.removeEventListener(name, onInput, true);
    };
  }, []);

  // The frame follows the page's theme. Opened by itself it has no page to follow.
  useEffect(() => {
    if (window.parent === window) return;
    const page = window.parent.document.documentElement;
    const watcher = new MutationObserver(() => setScheme(pageScheme()));
    watcher.observe(page, { attributes: true, attributeFilter: ["data-scheme"] });
    return () => watcher.disconnect();
  }, []);

  useStayInside(outside);

  // The report's own places are the demo's. The preview is the printed page of
  // the finding on screen; anywhere else is outside.
  const here = href(route);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the address changes
  useEffect(() => {
    const preview = route.name === "project" && route.view === "report";
    if ((route.name === "project" || route.name === "finding") && !preview) {
      inside.current = route;
      return;
    }
    const back = inside.current;
    navigate(back, true);
    if (!preview) return outside("The demo is this one report.");
    void printedPage(back).then(setSheet);
  }, [here]);

  return (
    <>
      {open && (route.name === "project" || route.name === "finding") ? (
        <Workspace key={`${run}-${route.projectId}`} route={route} />
      ) : null}
      {sheet ? (
        <PrintedPage
          {...sheet}
          onClose={leaveSheet}
          onNewProject={() => host.current?.newProject()}
        />
      ) : null}
      <Toaster />
    </>
  );
}

/** Resolves once the write-up is drawn in its faces: the frame can be shown. */
async function drawn(): Promise<void> {
  await document.fonts.ready;
  for (let tries = 0; tries < 200 && !document.querySelector(".cm-content"); tries++) {
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");
void seed().then(() => {
  navigate(START, true);
  createRoot(root).render(<Frame />);
});
