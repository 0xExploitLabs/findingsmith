import { useEffect, useState } from "react";
import { findingRef } from "../../domain/numbering";
import { reportChecks } from "../report/checks";
import { afterGaps } from "../workspace/useReadiness";
import type { ProjectRow } from "./shared";

/**
 * The count for a project as it was last edited. Reading every write-up of
 * every project takes a moment, and the list is loaded again after each
 * rename, copy and visit; an unchanged project keeps its answer.
 */
const known = new Map<string, { stamp: string; open: number }>();

function stampOf({ project, findings }: ProjectRow): string {
  // ISO dates sort as text.
  const edited = findings
    .map((f) => f.updatedAt)
    .sort()
    .at(-1);
  return `${project.updatedAt} ${findings.length} ${edited}`;
}

/**
 * How many checks each project's report still has open, by project id: the
 * number the project's own "Before sending" shows. Worked out in the
 * background, one project after another, so a project is absent until its
 * turn has come.
 */
export function useOpenChecks(rows: ProjectRow[] | null): ReadonlyMap<string, number> {
  const [open, setOpen] = useState<ReadonlyMap<string, number>>(new Map());

  useEffect(() => {
    if (!rows) return;
    const counted = new Map<string, number>();
    const queue: ProjectRow[] = [];
    for (const row of rows) {
      const before = known.get(row.project.id);
      if (before?.stamp === stampOf(row)) counted.set(row.project.id, before.open);
      else queue.push(row);
    }
    setOpen(new Map(counted));

    let stop = () => {};
    const next = () => {
      const row = queue.shift();
      if (!row) return;
      const { project, findings } = row;
      stop = afterGaps(findings, () => {
        const refs = new Map(findings.map((f) => [f.id, findingRef(project.idPrefix, f.number)]));
        const count = reportChecks(project, findings, refs).filter((c) => !c.ok).length;
        known.set(project.id, { stamp: stampOf(row), open: count });
        counted.set(project.id, count);
        setOpen(new Map(counted));
        next();
      });
    };
    next();
    return () => stop();
  }, [rows]);

  return open;
}
