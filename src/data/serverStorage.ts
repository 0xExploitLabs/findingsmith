import type { Asset, Finding, Project } from "../domain/types";
import { blobToDataUrl, dataUrlToBlob } from "./dataUrl";
import type { StoredAsset } from "./localApi";
import { ask, onceThere, onReturn } from "./localLink";
import { onAnyWritten, onWritten, reportUnreadable } from "./localServer";
import type { CustomEntry } from "./myLibrary";
import { clearPending, isOutdated, type Pending, readPending } from "./pending";
import { type Edits, type Place, PROJECT_GONE, type WholeProject } from "./storage";

export { clearPending, stashPending } from "./pending";
export { onAnyWritten as onListChanged, onReturn, onWritten as onWrittenElsewhere };

/*
 * Projects as files on this computer, through the local server. The files are
 * the only copy: a tab keeps nothing but the edits it has not saved yet.
 */

export const place: Place = { name: "this computer", within: "on this computer" };

/** Files are not the browser's to evict. */
export async function requestPersistence(): Promise<void> {}

/** The writes of this tab run one after another: two requests at once could arrive in either order. */
let last: Promise<unknown> = Promise.resolve();
const write: typeof ask = (name, what) => {
  const run = last.then(() => ask(name, what));
  last = run.catch(() => {});
  return run;
};

/** What a tab has kept, by project: an edit is written to one at a time. */
function byProject({ key, projects, findings, base }: Pending) {
  const ids = new Set([...projects.map((p) => p.id), ...findings.map((f) => f.projectId)]);
  return [...ids].map((projectId) => {
    const of = (kept: Pick<Pending, "projects" | "findings">) => ({
      projects: kept.projects.filter((p) => p.id === projectId),
      findings: kept.findings.filter((f) => f.projectId === projectId),
    });
    return { projectId, edits: { key, ...of({ projects, findings }) }, base: base && of(base) };
  });
}

/**
 * Writes what tabs were cut off from writing as they closed, unless a person
 * has edited it later. All of it is asked for at once, so that an edit made in
 * this tab from here on is written after it.
 */
export async function finishPending(): Promise<void> {
  await Promise.all(
    readPending()
      .flatMap(byProject)
      .map(async ({ projectId, edits, base }) => {
        try {
          const { kept } = await write("saveEdits", {
            projectId,
            project: edits.projects[0] ?? null,
            findings: edits.findings,
            base: { project: base?.projects[0] ?? null, findings: base?.findings ?? [] },
            onlyNewer: true,
          });
          // A project that is not there may be in another data folder, served here at another time.
          if (kept || isOutdated(edits)) clearPending(edits);
        } catch {
          // Kept, for the next time.
        }
      }),
  );
}

/**
 * Done when the page opens, and each time the server is back. What is read
 * waits for it, so that it has every edit that was kept: a screen may have been
 * left, and its edits with it, while the server was away.
 */
let finished: Promise<void> | undefined;
onReturn(() => {
  // After the open project has kept its latest edits, which it does as it hears the same.
  finished = Promise.resolve().then(finishPending);
});
const get: typeof ask = (name, what) =>
  onceThere(async () => {
    finished ??= finishPending();
    await finished;
    return ask(name, what);
  });

export async function listProjects(): Promise<Project[]> {
  const { projects, unreadable } = await get("listProjects", {});
  reportUnreadable("projects", unreadable);
  return projects;
}

export async function getProject(projectId: string): Promise<Project | undefined> {
  return (await get("getProject", { projectId })).project ?? undefined;
}

export async function putProject(project: Project): Promise<void> {
  await write("putProject", { project });
}

const stored = async ({ blob, ...asset }: Asset): Promise<StoredAsset> => ({
  ...asset,
  data: await blobToDataUrl(blob),
});

const loaded = async ({ data, ...asset }: StoredAsset): Promise<Asset> => ({
  ...asset,
  blob: await dataUrlToBlob(data),
});

export async function putProjectBundle(
  project: Project,
  findings: Finding[],
  assets: Asset[],
): Promise<void> {
  await write("putProjectBundle", {
    project,
    findings,
    assets: await Promise.all(assets.map(stored)),
  });
}

export async function saveEdits(
  projectId: string,
  { project = null, findings = [], base }: Edits,
): Promise<boolean> {
  return (await write("saveEdits", { projectId, project, findings, base })).kept;
}

export async function renameProject(projectId: string, name: string): Promise<boolean> {
  return (await write("renameProject", { projectId, name })).kept;
}

export async function deleteProject(projectId: string): Promise<void> {
  await write("deleteProject", { projectId });
  reportUnreadable(projectId, []);
}

export async function listFindings(projectId: string): Promise<Finding[]> {
  const { findings, unreadable } = await get("listFindings", { projectId });
  reportUnreadable(projectId, unreadable);
  return findings;
}

export async function deleteFindings(projectId: string, ids: string[]): Promise<void> {
  await write("deleteFindings", { projectId, ids });
}

export async function getAsset(id: string): Promise<Asset | undefined> {
  const { asset } = await get("getAsset", { id });
  return asset ? loaded(asset) : undefined;
}

export async function getWholeProject(projectId: string): Promise<WholeProject | undefined> {
  const [{ project }, { findings, unreadable }, { assets }] = await Promise.all([
    get("getProject", { projectId }),
    get("listFindings", { projectId }),
    get("listAssets", { projectId }),
  ]);
  if (unreadable.length > 0) {
    throw new Error(
      `This project was not copied: ${unreadable.length === 1 ? "a finding" : `${unreadable.length} findings`} could not be read. Repair or remove ${unreadable.join(", ")}.`,
    );
  }
  return project ? { project, findings, assets: await Promise.all(assets.map(loaded)) } : undefined;
}

export async function putAsset(asset: Asset): Promise<void> {
  const { kept } = await write("putAsset", { asset: await stored(asset) });
  if (!kept) throw new Error(PROJECT_GONE);
}

export async function listLibraryEntries(): Promise<CustomEntry[]> {
  const { entries, unreadable } = await get("listLibraryEntries", {});
  reportUnreadable("library", unreadable);
  return entries;
}

export async function putLibraryEntries(entries: CustomEntry[]): Promise<void> {
  await write("putLibraryEntries", { entries });
}

export async function deleteLibraryEntry(id: string): Promise<void> {
  await write("deleteLibraryEntry", { id });
}
