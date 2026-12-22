import { type DBSchema, type IDBPDatabase, openDB } from "idb";
import { normalizeFinding, normalizeProject } from "../domain/factories";
import { numberFindings } from "../domain/numbering";
import type { Asset, Finding, Project } from "../domain/types";
import { type CustomEntry, normalizeCustomEntry } from "./myLibrary";

/**
 * Everything lives in this browser's IndexedDB. Nothing is sent anywhere.
 * IndexedDB rather than localStorage because reports carry screenshots, and
 * localStorage is capped at a few megabytes of strings per origin.
 */
interface AppDB extends DBSchema {
  projects: { key: string; value: Project };
  findings: { key: string; value: Finding; indexes: { projectId: string } };
  assets: { key: string; value: Asset; indexes: { projectId: string } };
  /** Library entries of your own, shared by every project in this browser. */
  library: { key: string; value: CustomEntry };
}

// The tool was first called Debrief. Stored data keeps that name, so a rename loses nothing.
const DB_NAME = "debrief";
// 2: the `library` store for entries of your own.
const DB_VERSION = 2;

let dbPromise: Promise<IDBPDatabase<AppDB>> | null = null;

function db(): Promise<IDBPDatabase<AppDB>> {
  dbPromise ??= openDB<AppDB>(DB_NAME, DB_VERSION, {
    // Each step creates only what its version added, so the stores of an older version are kept.
    upgrade(database, oldVersion) {
      if (oldVersion < 1) {
        database.createObjectStore("projects", { keyPath: "id" });
        database
          .createObjectStore("findings", { keyPath: "id" })
          .createIndex("projectId", "projectId");
        database
          .createObjectStore("assets", { keyPath: "id" })
          .createIndex("projectId", "projectId");
      }
      if (oldVersion < 2) database.createObjectStore("library", { keyPath: "id" });
    },
  }).then(async (database) => {
    await replayPending(database);
    return database;
  });
  return dbPromise;
}

/**
 * Edits on their way to IndexedDB. A write still running when the page
 * unloads is cut off with it, so each one is first kept in localStorage,
 * which is written at once, until it lands; whatever is left is written to
 * IndexedDB when it next opens.
 */
const PENDING = "findingsmith:pending";

interface Pending {
  projects: Project[];
  findings: Finding[];
}

function readPending(): Pending {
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
    // Storage full or blocked: the IndexedDB write still runs.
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

/**
 * Writes stashed edits over the stored records. Only records that still exist
 * are written, so a deleted finding never comes back, and only when the stash
 * is as new as the stored copy, so another tab's later edit is kept.
 */
async function replayPending(database: IDBPDatabase<AppDB>): Promise<void> {
  const pending = readPending();
  const { projects, findings } = pending;
  if (projects.length + findings.length === 0) return;
  const tx = database.transaction(["projects", "findings"], "readwrite");
  const put = async <S extends "projects" | "findings">(store: S, record: AppDB[S]["value"]) => {
    const stored = await tx.objectStore(store).get(record.id);
    if (stored && record.updatedAt >= stored.updatedAt) await tx.objectStore(store).put(record);
  };
  await Promise.all([
    ...projects.map((p) => put("projects", p)),
    ...findings.map((f) => put("findings", f)),
    tx.done,
  ]);
  clearPending(pending);
  for (const id of new Set([...projects.map((p) => p.id), ...findings.map((f) => f.projectId)])) {
    otherTabs().postMessage(id);
  }
}

/** Writes what a tab that has since closed was cut off from writing. */
export async function finishPending(): Promise<void> {
  await replayPending(await db());
}

/**
 * Whether this browser holds projects, kept where index.html can read it
 * before the first paint: the landing page in the site's HTML lists none, so
 * it is shown only to a browser that has none. A hint, written when the
 * projects are read or added to. IndexedDB holds the truth, and a stale hint
 * costs one slower first screen, never a wrong one.
 */
const HAS_PROJECTS = "findingsmith:projects";

function noteProjects(any: boolean): void {
  try {
    if (any) localStorage.setItem(HAS_PROJECTS, "1");
    else localStorage.removeItem(HAS_PROJECTS);
  } catch {
    // Unavailable: the landing page shows first, then the projects on it.
  }
}

/** Asks the browser not to evict this origin's data under storage pressure. */
export async function requestPersistence(): Promise<void> {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
      await navigator.storage.persist();
    }
  } catch {
    // Not supported or refused; data still persists under normal conditions.
  }
}

export async function listProjects(): Promise<Project[]> {
  const all = await (await db()).getAll("projects");
  noteProjects(all.length > 0);
  return all.map(normalizeProject).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getProject(id: string): Promise<Project | undefined> {
  const p = await (await db()).get("projects", id);
  return p ? normalizeProject(p) : undefined;
}

export async function putProject(project: Project): Promise<void> {
  await (await db()).put("projects", project);
  noteProjects(true);
}

/** Where this browser's tabs tell each other which project they have just written. Opened on first use. */
let tabs: BroadcastChannel | null = null;
const otherTabs = () => {
  tabs ??= new BroadcastChannel("findingsmith");
  return tabs;
};

/** Runs `then` each time another tab has written to the project, or deleted it. Returns what stops it. */
export function onWrittenElsewhere(projectId: string, then: () => void): () => void {
  const heard = (e: MessageEvent<unknown>) => {
    if (e.data === projectId) then();
  };
  const channel = otherTabs();
  channel.addEventListener("message", heard);
  return () => channel.removeEventListener("message", heard);
}

/** What an edit says when its project was deleted meanwhile, in another tab. */
export const PROJECT_GONE = "This project was deleted in another tab.";

/**
 * Writes edits to a project, and to its findings, in one go. Only while the
 * project exists: false, with nothing written, once another tab has deleted it.
 */
export async function saveEdits(
  projectId: string,
  { project, findings = [] }: { project?: Project | null; findings?: Finding[] },
): Promise<boolean> {
  const tx = (await db()).transaction(["projects", "findings"], "readwrite");
  const projects = tx.objectStore("projects");
  if ((await projects.getKey(projectId)) === undefined) return false;
  await Promise.all([
    project ? projects.put(project) : null,
    ...findings.map((f) => tx.objectStore("findings").put(f)),
    tx.done,
  ]);
  otherTabs().postMessage(projectId);
  return true;
}

/** Changes only the name, so a list read before another tab's edits does not undo them. */
export async function renameProject(id: string, name: string): Promise<boolean> {
  const tx = (await db()).transaction("projects", "readwrite");
  const stored = await tx.store.get(id);
  if (!stored) return false;
  const updatedAt = new Date().toISOString();
  await Promise.all([tx.store.put({ ...stored, name, updatedAt }), tx.done]);
  otherTabs().postMessage(id);
  return true;
}

export async function deleteProject(id: string): Promise<void> {
  const tx = (await db()).transaction(["projects", "findings", "assets"], "readwrite");
  await tx.objectStore("projects").delete(id);
  for (const store of ["findings", "assets"] as const) {
    const keys = await tx.objectStore(store).index("projectId").getAllKeys(id);
    for (const key of keys) await tx.objectStore(store).delete(key);
  }
  await tx.done;
  otherTabs().postMessage(id);
}

/**
 * A project's findings in manual order. Findings saved before IDs were stable
 * are numbered here, with the rest of their project, and stored with their
 * number, so the ID they are shown with is theirs from now on.
 */
export async function listFindings(projectId: string): Promise<Finding[]> {
  const database = await db();
  const stored = (await database.getAllFromIndex("findings", "projectId", projectId)).map(
    normalizeFinding,
  );
  const numbered = numberFindings(stored);
  const changed = numbered.filter((f, i) => f !== stored[i]);
  if (changed.length > 0) await putFindings(changed);
  return numbered.sort((a, b) => a.order - b.order);
}

export async function putFindings(findings: Finding[]): Promise<void> {
  const tx = (await db()).transaction("findings", "readwrite");
  await Promise.all([...findings.map((f) => tx.store.put(f)), tx.done]);
}

export async function deleteFinding(id: string): Promise<void> {
  await (await db()).delete("findings", id);
}

/** Deletes several findings at once: all of them go, or none. */
export async function deleteFindings(ids: string[]): Promise<void> {
  const tx = (await db()).transaction("findings", "readwrite");
  await Promise.all([...ids.map((id) => tx.store.delete(id)), tx.done]);
}

export async function getAsset(id: string): Promise<Asset | undefined> {
  return (await db()).get("assets", id);
}

export async function listAssets(projectId: string): Promise<Asset[]> {
  return (await db()).getAllFromIndex("assets", "projectId", projectId);
}

/** Keeps an image for a project that exists, so none is left behind by one that was deleted. */
export async function putAsset(asset: Asset): Promise<void> {
  const tx = (await db()).transaction(["projects", "assets"], "readwrite");
  const project = await tx.objectStore("projects").getKey(asset.projectId);
  if (project === undefined) throw new Error(PROJECT_GONE);
  await Promise.all([tx.objectStore("assets").put(asset), tx.done]);
}

/** Writes a whole project in one transaction, used by import. */
export async function putProjectBundle(
  project: Project,
  findings: Finding[],
  assets: Asset[],
): Promise<void> {
  const tx = (await db()).transaction(["projects", "findings", "assets"], "readwrite");
  await tx.objectStore("projects").put(project);
  for (const f of findings) await tx.objectStore("findings").put(f);
  for (const a of assets) await tx.objectStore("assets").put(a);
  await tx.done;
  noteProjects(true);
}

/** Your own library entries, newest first. Records that cannot be read are skipped. */
export async function listLibraryEntries(): Promise<CustomEntry[]> {
  const all = await (await db()).getAll("library");
  return all
    .map(normalizeCustomEntry)
    .filter((e): e is CustomEntry => e !== null)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function putLibraryEntries(entries: CustomEntry[]): Promise<void> {
  const tx = (await db()).transaction("library", "readwrite");
  await Promise.all([...entries.map((e) => tx.store.put(e)), tx.done]);
}

export async function deleteLibraryEntry(id: string): Promise<void> {
  await (await db()).delete("library", id);
}
