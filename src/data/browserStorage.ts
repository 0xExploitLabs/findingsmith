import { type DBSchema, type IDBPDatabase, openDB } from "idb";
import { normalizeFinding, normalizeProject } from "../domain/factories";
import { numberFindings } from "../domain/numbering";
import type { Asset, Finding, Project } from "../domain/types";
import { type CustomEntry, normalizeCustomEntry } from "./myLibrary";
import { clearPending, type Pending, readPending, stashPending as stash } from "./pending";
import { type Edits, type Place, PROJECT_GONE, type WholeProject } from "./storage";

export { clearPending } from "./pending";

/** Without what the edits started from: only the tester writes here, and nothing is merged. */
export const stashPending = (projects: Project[], findings: Finding[]): Pending =>
  stash(projects, findings);

export const place: Place = { name: "this browser", within: "in this browser" };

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
 * Writes stashed edits over the stored records. Only records that still exist
 * are written, so a deleted finding never comes back, and only when the stash
 * is as new as the stored copy, so another tab's later edit is kept.
 */
async function replayPending(database: IDBPDatabase<AppDB>): Promise<void> {
  const pending = readPending();
  const projects = pending.flatMap((kept) => kept.projects);
  const findings = pending.flatMap((kept) => kept.findings);
  if (projects.length + findings.length === 0) return;
  const tx = database.transaction(["projects", "findings"], "readwrite");
  const put = async <S extends "projects" | "findings">(store: S, record: AppDB[S]["value"]) => {
    const stored = await tx.objectStore(store).get(record.id);
    if (stored && record.updatedAt >= stored.updatedAt) await tx.objectStore(store).put(record);
  };
  // One after another: two tabs may each have kept an edit of the same record.
  for (const p of projects) await put("projects", p);
  for (const f of findings) await put("findings", f);
  await tx.done;
  for (const kept of pending) clearPending(kept);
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

/** The list is read when it is opened: other tabs do not change it. */
export function onListChanged(): () => void {
  return () => {};
}

/** This browser's own storage is always within reach. */
export function onReturn(): () => void {
  return () => {};
}

/** Runs `then` each time another tab has written to the project, or deleted it. Returns what stops it. */
export function onWrittenElsewhere(projectId: string, then: () => void): () => void {
  const heard = (e: MessageEvent<unknown>) => {
    if (e.data === projectId) then();
  };
  const channel = otherTabs();
  channel.addEventListener("message", heard);
  return () => channel.removeEventListener("message", heard);
}

/**
 * Writes edits to a project, and to its findings, in one go. Only while the
 * project exists: false, with nothing written, once another tab has deleted it.
 */
export async function saveEdits(
  projectId: string,
  { project, findings = [] }: Edits,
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

async function putFindings(findings: Finding[]): Promise<void> {
  const tx = (await db()).transaction("findings", "readwrite");
  await Promise.all([...findings.map((f) => tx.store.put(f)), tx.done]);
}

/** Deletes several findings at once: all of them go, or none. */
export async function deleteFindings(_projectId: string, ids: string[]): Promise<void> {
  const tx = (await db()).transaction("findings", "readwrite");
  await Promise.all([...ids.map((id) => tx.store.delete(id)), tx.done]);
}

export async function getAsset(id: string): Promise<Asset | undefined> {
  return (await db()).get("assets", id);
}

export async function getWholeProject(id: string): Promise<WholeProject | undefined> {
  const [project, findings, assets] = await Promise.all([
    getProject(id),
    listFindings(id),
    (await db()).getAllFromIndex("assets", "projectId", id),
  ]);
  return project && { project, findings, assets };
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
