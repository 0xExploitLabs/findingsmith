import { useEffect, useRef, useState } from "react";
import type { Finding, Project } from "../../domain/types";
import { type Check, gapsOf, hasGapsCached, reportChecks } from "../report/checks";

export interface Readiness {
  /** What each finding still needs, by finding id: empty when it is ready. */
  gaps: ReadonlyMap<string, string[]>;
  /** The preview screen's checks, the open ones first in the order it lists them. */
  checks: Check[];
  /** How many checks are open. */
  issues: number;
}

/**
 * Whether a check is the one that lists what a finding lacks. `reportChecks`
 * names those after their finding, and the overview folds them into one line.
 */
export function isGapCheck(check: Check): boolean {
  return check.id.startsWith("gaps-");
}

const PAUSE = 400;
/** Longest stretch of parsing before the browser gets a frame. */
const SLICE = 12;

/**
 * Works out what each of `findings` lacks, a slice at a time so the browser
 * keeps its frames, then calls `done`. Returns a way to call it off.
 */
export function afterGaps(findings: Finding[], done: () => void, delay = 0): () => void {
  let timer: ReturnType<typeof setTimeout>;
  const pending = findings.filter((f) => !hasGapsCached(f));
  const step = () => {
    const start = performance.now();
    while (pending.length > 0 && performance.now() - start < SLICE) {
      const next = pending.pop();
      if (next) gapsOf(next);
    }
    if (pending.length > 0) timer = setTimeout(step, 0);
    else done();
  };
  timer = setTimeout(step, delay);
  return () => clearTimeout(timer);
}

/**
 * Where the report stands, for the sidebar and the overview. Worked out after
 * a pause in the typing and in slices, so a report of 200 findings never holds
 * up a keystroke; and handed on unchanged when nothing it says has changed,
 * so the sidebar is not drawn again for nothing. Null until the first pass.
 */
export function useReadiness(
  project: Project | null,
  findings: Finding[],
  refs: Map<string, string>,
): Readiness | null {
  const [readiness, setReadiness] = useState<Readiness | null>(null);
  const first = useRef(true);

  useEffect(() => {
    if (!project) return;
    const delay = first.current ? 0 : PAUSE;
    first.current = false;
    return afterGaps(
      findings,
      () => {
        const checks = reportChecks(project, findings, refs);
        const gaps = new Map(findings.map((f) => [f.id, gapsOf(f)]));
        setReadiness((before) =>
          before && sameGaps(before.gaps, gaps) && sameChecks(before.checks, checks)
            ? before
            : { gaps, checks, issues: checks.filter((c) => !c.ok).length },
        );
      },
      delay,
    );
  }, [project, findings, refs]);

  return readiness;
}

function sameGaps(a: ReadonlyMap<string, string[]>, b: ReadonlyMap<string, string[]>): boolean {
  if (a.size !== b.size) return false;
  for (const [id, gaps] of b) if (a.get(id)?.join() !== gaps.join()) return false;
  return true;
}

function sameChecks(a: Check[], b: Check[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (c, i) =>
        c.id === b[i]?.id &&
        c.ok === b[i]?.ok &&
        c.label === b[i]?.label &&
        c.quote === b[i]?.quote,
    )
  );
}
