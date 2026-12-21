import { useCallback, useEffect, useRef, useState } from "react";
import type { Finding, Project } from "../../domain/types";
import type { RenderedReport } from "../../pdf/render";
import type { OpenPdf } from "./pdfjs";

/** A render of the report, and the same file opened for drawing. */
export interface Render {
  report: RenderedReport;
  pdf: OpenPdf;
}

/**
 * The last render, kept while the screen is away, so coming back shows it at
 * once, where it was left, and only a changed report is made again. One
 * project at a time: opening another lets the last one go.
 */
let kept: {
  projectId: string;
  render: Render;
  /** What it was made from, to tell whether the report has changed since. */
  from: { project: Project; findings: Finding[] };
  /** Where the reader was: a page, counted from 0, with its fraction. */
  place: number;
  zoom: Zoom;
} | null = null;

/** Fit to the width of the window, or a share of the page's printed size. */
export type Zoom = "fit" | number;

/** Edits made while the preview is open are typeset after this pause. */
const PAUSE = 700;

/**
 * Renders the report for the preview and the download. The last good render
 * stays on screen while the next one is made, and an error leaves it there.
 */
export function usePreview(project: Project, findings: Finding[]) {
  const reuse = kept?.projectId === project.id ? kept : null;
  const [render, setRender] = useState<Render | null>(reuse?.render ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);
  const latest = useRef({ project, findings });
  latest.current = { project, findings };

  const build = useCallback(async (): Promise<RenderedReport | null> => {
    const id = ++generation.current;
    const from = latest.current;
    setBusy(true);
    setError(null);
    try {
      const [{ renderReport }, { openPdf }] = await Promise.all([
        import("../../pdf/render"),
        import("./pdfjs"),
      ]);
      const report = await renderReport(from.project, from.findings);
      const pdf = await openPdf(report.blob);
      if (id !== generation.current) {
        pdf.close();
        return null;
      }
      const next = { report, pdf };
      const before = kept;
      kept = {
        projectId: from.project.id,
        render: next,
        from,
        place: before?.projectId === from.project.id ? before.place : 0,
        zoom: before?.projectId === from.project.id ? before.zoom : "fit",
      };
      // The pages swap to the new file before the old one is let go.
      if (before) setTimeout(before.render.pdf.close, 0);
      setRender(next);
      return report;
    } catch (err) {
      if (id === generation.current) {
        const message = err instanceof Error ? err.message : String(err);
        // A deploy replaced the lazily loaded PDF engine while this tab was open.
        setError(
          /dynamically imported module|Importing a module script failed/i.test(message)
            ? "stale"
            : message,
        );
      }
      return null;
    } finally {
      if (id === generation.current) setBusy(false);
    }
  }, []);

  // On opening: made at once unless the kept render is of the report as it is.
  // After that, every change is made again after a pause in the typing.
  const opened = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: any change to the inputs schedules a rebuild
  useEffect(() => {
    const first = !opened.current;
    opened.current = true;
    if (first && reuse && reuse.from.project === project && reuse.from.findings === findings) {
      return;
    }
    const timer = setTimeout(() => void build(), first ? 0 : PAUSE);
    return () => clearTimeout(timer);
  }, [project, findings]);

  const stale = !render || kept?.from.project !== project || kept?.from.findings !== findings;
  return { render, busy, error, stale, build };
}

/** Where the preview of a project was left, to open there again. */
export function keptPlace(projectId: string): { place: number; zoom: Zoom } {
  return kept?.projectId === projectId ? kept : { place: 0, zoom: "fit" };
}

export function keepPlace(projectId: string, place: number, zoom: Zoom): void {
  if (kept?.projectId === projectId) kept = { ...kept, place, zoom };
}
