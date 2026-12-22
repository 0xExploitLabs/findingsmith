import { newId } from "../domain/factories";
import type { Finding, Project } from "../domain/types";
import type { EditBase } from "./storage";

/*
 * Edits on their way to where projects are stored. A write still running when
 * the page unloads is cut off with it, so each one is first kept in
 * localStorage, which is written at once, until it lands; whatever is left is
 * written when the app next opens. Each tab keeps its own, so that two tabs
 * with edits in one record do not replace each other's.
 */
const PENDING = "findingsmith:pending";
/** Where this tab keeps its edits. Those of version 0.2.0 are under `PENDING` itself. */
const OWN = `${PENDING}:${newId()}`;
/** How long edits are kept that nothing here can be done with, in milliseconds. */
const KEPT_FOR = 30 * 24 * 60 * 60 * 1000;

interface Kept {
  projects: Project[];
  findings: Finding[];
  /** What these edits started from, where the storage merges them with what others wrote. */
  base?: Pick<Kept, "projects" | "findings">;
}

export interface Pending extends Kept {
  /** Where they are kept. */
  key: string;
}

function read(key: string): Pending {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? "null");
    if (Array.isArray(raw?.projects) && Array.isArray(raw?.findings)) return { ...raw, key };
  } catch {
    // Unreadable or unavailable: there is nothing to replay.
  }
  return { key, projects: [], findings: [] };
}

function write({ key, ...kept }: Pending): void {
  try {
    if (kept.projects.length + kept.findings.length === 0) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(kept));
  } catch {
    // Storage full or blocked: the write itself still runs.
  }
}

function keys(): string[] {
  try {
    return Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? "").filter(
      (key) => key === PENDING || key.startsWith(`${PENDING}:`),
    );
  } catch {
    return [];
  }
}

/** When the last of these edits was made. */
const editedAt = ({ projects, findings }: Kept): string =>
  [...projects, ...findings].reduce((last, r) => (r.updatedAt > last ? r.updatedAt : last), "");

/** Whether edits are so old that whatever they belong to is not coming back. */
export const isOutdated = (kept: Kept): boolean =>
  Date.parse(editedAt(kept)) < Date.now() - KEPT_FOR;

/** What each tab has kept, in the order it was edited: of two edits of one record the later is written last. */
export function readPending(): Pending[] {
  return keys()
    .map(read)
    .sort((a, b) => editedAt(a).localeCompare(editedAt(b)));
}

/**
 * Keeps edits about to be written, the newest copy of each record winning,
 * with that of its `base`. Returns what to pass to `clearPending` once the
 * write has landed.
 */
export function stashPending(projects: Project[], findings: Finding[], base?: EditBase): Pending {
  const before = read(OWN);
  const merge = <T extends { id: string }>(a: T[], b: T[]) => [
    ...new Map([...a, ...b].map((r) => [r.id, r])).values(),
  ];
  write({
    key: OWN,
    projects: merge(before.projects, projects),
    findings: merge(before.findings, findings),
    base: base && {
      projects: merge(before.base?.projects ?? [], base.project ? [base.project] : []),
      findings: merge(before.base?.findings ?? [], base.findings),
    },
  });
  return { key: OWN, projects, findings };
}

/** Drops from the stash what a write has landed. A newer copy of the same record stays. */
export function clearPending(landed: Pending): void {
  const { key, projects, findings, base } = read(landed.key);
  const without = <T>(kept: T[], gone: T[]) => {
    const written = new Set(gone.map((r) => JSON.stringify(r)));
    return kept.filter((r) => !written.has(JSON.stringify(r)));
  };
  const left = {
    projects: without(projects, landed.projects),
    findings: without(findings, landed.findings),
  };
  const of = <T extends { id: string }>(bases: T[], kept: T[]) =>
    bases.filter((b) => kept.some((r) => r.id === b.id));
  write({
    key,
    ...left,
    base: base && {
      projects: of(base.projects, left.projects),
      findings: of(base.findings, left.findings),
    },
  });
}
