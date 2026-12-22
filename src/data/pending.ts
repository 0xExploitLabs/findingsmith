import type { Finding, Project } from "../domain/types";

/*
 * Edits on their way to where projects are stored. A write still running when
 * the page unloads is cut off with it, so each one is first kept in
 * localStorage, which is written at once, until it lands; whatever is left is
 * written when the app next opens.
 */
const PENDING = "findingsmith:pending";

export interface Pending {
  projects: Project[];
  findings: Finding[];
}

export function readPending(): Pending {
  try {
    const raw = JSON.parse(localStorage.getItem(PENDING) ?? "null");
    if (Array.isArray(raw?.projects) && Array.isArray(raw?.findings)) return raw;
  } catch {
    // Unreadable or unavailable: there is nothing to replay.
  }
  return { projects: [], findings: [] };
}

function writePending(pending: Pending): void {
  try {
    if (pending.projects.length + pending.findings.length === 0) localStorage.removeItem(PENDING);
    else localStorage.setItem(PENDING, JSON.stringify(pending));
  } catch {
    // Storage full or blocked: the write itself still runs.
  }
}

/**
 * Keeps edits about to be written, the newest copy of each record winning.
 * Returns what to pass to `clearPending` once the write has landed.
 */
export function stashPending(projects: Project[], findings: Finding[]): Pending {
  const before = readPending();
  const merge = <T extends { id: string }>(a: T[], b: T[]) => [
    ...new Map([...a, ...b].map((r) => [r.id, r])).values(),
  ];
  writePending({
    projects: merge(before.projects, projects),
    findings: merge(before.findings, findings),
  });
  return { projects, findings };
}

/**
 * Drops from the stash what a write has landed. A newer copy of the same
 * record stays, and so does what another tab stashed: every tab shares it.
 */
export function clearPending(landed: Pending): void {
  const { projects, findings } = readPending();
  const without = <T>(kept: T[], gone: T[]) => {
    const written = new Set(gone.map((r) => JSON.stringify(r)));
    return kept.filter((r) => !written.has(JSON.stringify(r)));
  };
  writePending({
    projects: without(projects, landed.projects),
    findings: without(findings, landed.findings),
  });
}
