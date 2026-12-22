import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import type {
  AddedFinding,
  Answer,
  Ask,
  FindingDraft,
  SectionAnswer,
  StoredAsset,
} from "../src/data/localApi";
import type { CustomEntry } from "../src/data/myLibrary";
import { createFinding } from "../src/domain/factories";
import { findingRef, nextNumber, numberFindings, settleNumbers } from "../src/domain/numbering";
import type { Finding, Project } from "../src/domain/types";
import { sectionSpan, withSection } from "../src/markdown/sections";
import { isWritten } from "../src/markdown/text";
import {
  isMissing,
  makeFolder,
  moveInto,
  namesIn,
  readFolder,
  readRecord,
  syncFolder,
  Unreadable,
  writeNew,
  writeWhole,
} from "./files";
import { later, mergeFinding, mergeProject } from "./merge";
import * as records from "./records";
import { revisionOf } from "./revision";

/** Asked for something that cannot be done as asked: the caller's mistake, not the server's. */
export class Refused extends Error {}

/** Another server writes this folder now. Whoever asked finds that one, and asks it again. */
export class Replaced extends Error {
  constructor() {
    super("Another Findingsmith server has taken the place of this one.");
  }
}

function checked(id: string): string {
  if (!records.isId(id)) throw new Refused(`${JSON.stringify(id)} is not a valid ID.`);
  return id;
}

const newest = (a: { updatedAt: string }, b: { updatedAt: string }) =>
  b.updatedAt.localeCompare(a.updatedAt);

/** When a person last changed a record. */
const editedAt = (record: Project | Finding) => record.editedAt ?? record.updatedAt;

/** A record as an agent changes it: the time of the last edit by hand stays known. */
const byAgent = <T extends Project | Finding>(record: T, updatedAt: string): T => ({
  ...record,
  updatedAt,
  editedAt: editedAt(record),
});

/** Whether a tab has a record as it is stored. */
const isSame = (stored: Project | Finding, sent: Project | Finding | null | undefined) =>
  isDeepStrictEqual({ ...stored, editedAt: undefined }, { ...sent, editedAt: undefined });

/** A tab's edit as it is stored: merged with what is there, when it says what it started from. */
function byHand<T extends Project | Finding>(
  edit: T,
  stored: T | undefined,
  base: T | undefined,
  merge: (base: T, mine: T, theirs: T) => T,
): T {
  if (!stored || !base) return { ...edit, editedAt: undefined };
  const merged = merge(base, edit, stored);
  const at = later(edit.updatedAt, editedAt(stored));
  return { ...merged, editedAt: at === merged.updatedAt ? undefined : at };
}

const forAgent = ({ name, idPrefix }: Project, finding: Finding): AddedFinding => ({
  finding,
  revision: revisionOf(finding),
  project: { name, idPrefix },
});

export type Store = Awaited<ReturnType<typeof openStore>>;

/**
 * The projects in the data folder, which hold the only copy:
 *
 *     projects/<project>/project.json
 *     projects/<project>/findings/<finding>.json
 *     projects/<project>/assets/<image>.json
 *     library/<entry>.json
 *     tmp/                       what is being written or deleted
 *
 * Only one process, the local server, opens it to write. A write is on the
 * disk before its promise resolves, and the writes to one project run one
 * after another. `mayWrite` is asked at the start of each turn, and throws once
 * another process has taken over.
 */
export async function openStore(home: string, mayWrite: () => Promise<void> = async () => {}) {
  const projects = join(home, "projects");
  const library = join(home, "library");
  const tmp = join(home, "tmp");

  for (const folder of [home, projects, library, tmp]) await makeFolder(folder);
  // What a crash cut off. Only names given here: the folder may have been its owner's before.
  for (const name of (await namesIn(tmp)).filter(records.isId)) {
    await rm(join(tmp, name), { recursive: true, force: true });
  }

  const folderOf = (projectId: string) => join(projects, checked(projectId));
  const projectFile = (id: string) => join(folderOf(id), "project.json");
  const findingsFolder = (projectId: string) => join(folderOf(projectId), "findings");
  const findingFile = (f: Pick<Finding, "id" | "projectId">) =>
    join(findingsFolder(f.projectId), `${checked(f.id)}.json`);
  const assetsFolder = (projectId: string) => join(folderOf(projectId), "assets");
  const libraryFile = (id: string) => join(library, `${checked(id)}.json`);

  const write = (path: string, record: object) => writeWhole(path, JSON.stringify(record), tmp);

  /** The last write asked for of each project, settled or not. */
  const queues = new Map<string, Promise<void>>();
  /** Runs `work` once every write asked for before it is done. */
  function inTurn<T>(key: string, work: () => Promise<T>): Promise<T> {
    const run = (queues.get(key) ?? Promise.resolve()).then(mayWrite).then(work);
    const settled = run.then(
      () => {},
      () => {},
    );
    queues.set(key, settled);
    void settled.then(() => {
      if (queues.get(key) === settled) queues.delete(key);
    });
    return run;
  }

  /** Takes a file or a folder out of the way in one step, then deletes it. */
  async function discard(path: string): Promise<void> {
    const gone = join(tmp, randomUUID());
    try {
      await moveInto(path, gone);
    } catch (error) {
      if (isMissing(error)) return;
      throw error;
    }
    await syncFolder(dirname(path));
    await rm(gone, { recursive: true, force: true });
  }

  async function readProject(id: string): Promise<Project | undefined> {
    const project = await readRecord(projectFile(id), records.project);
    if (project && project.id !== id) throw new Unreadable(projectFile(id));
    return project;
  }

  /** A project's findings, oldest first. Only in the project's turn: it writes the numbers that were missing. */
  async function readFindings(projectId: string) {
    const { records: stored, unreadable } = await readFolder(
      findingsFolder(projectId),
      records.finding,
      (f) => f.projectId === projectId,
    );
    stored.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const findings = numberFindings(stored);
    for (const [i, f] of findings.entries()) if (f !== stored[i]) await write(findingFile(f), f);
    return { findings, unreadable };
  }

  /** Puts a whole new project in place in one step. */
  async function create(project: Project, findings: Finding[], assets: StoredAsset[]) {
    const folder = join(tmp, randomUUID());
    const parts: [string, { id: string; projectId: string }[]][] = [
      [join(folder, "findings"), findings],
      [join(folder, "assets"), assets],
    ];
    try {
      await makeFolder(folder);
      await writeNew(join(folder, "project.json"), JSON.stringify(project));
      for (const [part, all] of parts) {
        await makeFolder(part);
        for (const record of all) {
          if (record.projectId !== project.id) throw new Refused("It is part of another project.");
          await writeNew(join(part, `${checked(record.id)}.json`), JSON.stringify(record));
        }
        await syncFolder(part);
      }
      await syncFolder(folder);
      await moveInto(folder, folderOf(project.id));
    } catch (error) {
      await rm(folder, { recursive: true, force: true }).catch(() => {});
      throw error;
    }
  }

  /** Stores what an agent wrote of a finding, and gives what it is told of it. Only in the project's turn. */
  async function writeForAgent(project: Project, finding: Finding): Promise<AddedFinding> {
    await write(findingFile(finding), finding);
    await write(projectFile(project.id), byAgent(project, finding.updatedAt));
    return forAgent(project, finding);
  }

  return {
    async listProjects(): Promise<Answer<"listProjects">> {
      const found: Project[] = [];
      const unreadable: string[] = [];
      for (const id of (await namesIn(projects)).filter(records.isId)) {
        try {
          const project = await readProject(id);
          if (project) found.push(project);
        } catch (error) {
          if (!(error instanceof Unreadable)) throw error;
          unreadable.push(error.path);
        }
      }
      return { projects: found.sort(newest), unreadable };
    },

    async getProject(id: string): Promise<Project | undefined> {
      return readProject(id);
    },

    async putProject(project: Project): Promise<void> {
      const path = projectFile(project.id);
      await inTurn(project.id, async () => {
        if (await readProject(project.id)) await write(path, project);
        else await create(project, [], []);
      });
    },

    async putProjectBundle(
      project: Project,
      findings: Finding[],
      assets: StoredAsset[],
    ): Promise<void> {
      checked(project.id);
      await inTurn(project.id, async () => {
        if (await readProject(project.id)) throw new Refused("This project is already stored.");
        await create(project, findings, assets);
      });
    },

    /**
     * Merges an edit with what was written since its `base`: see merge.ts. This is
     * the one place that does, in the project's turn, so nothing comes between.
     * `changed` says that something was stored otherwise than it came.
     */
    async saveEdits({
      projectId,
      project,
      findings,
      base,
      onlyNewer,
    }: Ask<"saveEdits">): Promise<{ kept: boolean; changed: boolean }> {
      checked(projectId);
      for (const f of findings) checked(f.id);
      if ([project?.id, ...findings.map((f) => f.projectId)].some((id) => id && id !== projectId)) {
        throw new Refused("An edit is of another project.");
      }
      return inTurn(projectId, async () => {
        const before = await readProject(projectId);
        if (!before) return { kept: false, changed: false };
        const { findings: stored, unreadable } = await readFindings(projectId);
        const blocked = findings.map(findingFile).find((path) => unreadable.includes(path));
        if (blocked) throw new Unreadable(blocked);

        const known = new Map(stored.map((f) => [f.id, f]));
        const bases = new Map(base?.findings.map((f) => [f.id, f]));
        // One of the same time is this very edit: it was stored, and its tab never heard.
        const isNewer = <T extends Project | Finding>(edit: T, over?: T, from?: T | null) => {
          if (!onlyNewer) return true;
          if (!over || edit.updatedAt === editedAt(over)) return false;
          // Nobody edited it by hand since: the edit is newer, whatever the clock said then.
          return edit.updatedAt > editedAt(over) || (!!from && editedAt(from) === editedAt(over));
        };
        const next =
          project && isNewer(project, before, base?.project)
            ? byHand(project, before, base?.project ?? undefined, mergeProject)
            : null;
        const sent = findings.filter((f) => isNewer(f, known.get(f.id), bases.get(f.id)));
        const saving = sent.map((f) => byHand(f, known.get(f.id), bases.get(f.id), mergeFinding));
        const ids = new Set(saving.map((f) => f.id));
        const settled = settleNumbers(saving, {
          others: stored.filter((f) => !ids.has(f.id)),
          stored: new Map(stored.map((f) => [f.id, f.number])),
          last: (next ?? before).lastNumber,
        });
        for (const f of settled) await write(findingFile(f), f);
        if (next) await write(projectFile(projectId), next);
        const asSent =
          settled.every((f, i) => isSame(f, sent[i])) && (!next || isSame(next, project));
        return { kept: true, changed: !asSent };
      });
    },

    async renameProject(id: string, name: string): Promise<boolean> {
      checked(id);
      return inTurn(id, async () => {
        const project = await readProject(id);
        if (!project) return false;
        const updatedAt = new Date().toISOString();
        await write(projectFile(id), { ...project, name, updatedAt, editedAt: undefined });
        return true;
      });
    },

    async deleteProject(id: string): Promise<void> {
      const folder = folderOf(id);
      await inTurn(id, () => discard(folder));
    },

    async listFindings(projectId: string): Promise<Answer<"listFindings">> {
      checked(projectId);
      const { findings, unreadable } = await inTurn(projectId, () => readFindings(projectId));
      return { findings: findings.sort((a, b) => a.order - b.order), unreadable };
    },

    async deleteFindings(projectId: string, ids: string[]): Promise<void> {
      checked(projectId);
      for (const id of ids) checked(id);
      await inTurn(projectId, async () => {
        const project = await readProject(projectId);
        if (!project) return;
        const { findings } = await readFindings(projectId);
        const gone = findings.filter((f) => ids.includes(f.id));
        // First, so that no finding added from here on gets an ID the client may have seen.
        const lastNumber = nextNumber(gone, project.lastNumber) - 1;
        if (lastNumber !== project.lastNumber) {
          await write(projectFile(projectId), { ...project, lastNumber });
        }
        for (const f of gone) await discard(findingFile(f));
      });
    },

    /** Null when there is no such project. The same `id` again adds nothing, and answers the same. */
    async addFinding(
      projectId: string,
      id: string,
      draft: FindingDraft,
    ): Promise<AddedFinding | null> {
      checked(projectId);
      checked(id);
      return inTurn(projectId, async () => {
        const project = await readProject(projectId);
        if (!project) return null;
        const { findings } = await readFindings(projectId);
        const already = findings.find((f) => f.id === id);
        if (already) return forAgent(project, already);
        const number = nextNumber(findings, project.lastNumber);
        const order = findings.reduce((max, f) => Math.max(max, f.order), -1) + 1;
        const finding = { ...createFinding(projectId, { order, number }), ...draft, id };
        // Noted, so that no other finding gets it while this one's file cannot be read.
        return writeForAgent({ ...project, lastNumber: number }, finding);
      });
    },

    /** Text that somebody wrote is replaced only for an agent that has read the finding as it is now. */
    async writeSection({
      projectId,
      ref,
      findingId,
      title,
      text,
      revision,
    }: Ask<"writeSection">): Promise<SectionAnswer> {
      checked(projectId);
      return inTurn(projectId, async () => {
        const project = await readProject(projectId);
        if (!project) return { kind: "noProject" };
        const { findings } = await readFindings(projectId);
        const names = findings.map((f) => ({
          id: f.id,
          ref: findingRef(project.idPrefix, f.number),
          title: f.title,
        }));
        const named = names.find((n) => n.ref.toLowerCase() === ref.toLowerCase());
        const finding = findings.find((f) => f.id === named?.id);
        if (!finding || finding.id !== findingId) return { kind: "otherFinding", findings: names };

        const span = sectionSpan(finding.body, title);
        const before = span ? finding.body.slice(span.from, span.to) : "";
        // Asked again after a lost answer: it is written already.
        if (before === text.trim()) return { kind: "written", ...forAgent(project, finding) };
        if (isWritten(before) && revision !== revisionOf(finding)) {
          return { kind: "taken", text: before, ...forAgent(project, finding) };
        }
        const written = {
          ...byAgent(finding, new Date().toISOString()),
          body: withSection(finding.body, title, text),
        };
        return { kind: "written", ...(await writeForAgent(project, written)) };
      });
    },

    /** An image is asked for by its own ID alone: a write-up does not say which project it is in. */
    async getAsset(id: string): Promise<StoredAsset | null> {
      checked(id);
      for (const projectId of (await namesIn(projects)).filter(records.isId)) {
        const path = join(assetsFolder(projectId), `${id}.json`);
        const asset = await readRecord(path, records.asset);
        if (asset) return asset;
      }
      return null;
    },

    async listAssets(projectId: string): Promise<StoredAsset[]> {
      const { records: assets, unreadable } = await readFolder(
        assetsFolder(projectId),
        records.asset,
      );
      // Asked for by an export: a file without one of its images could pass for a backup.
      if (unreadable[0]) throw new Unreadable(unreadable[0]);
      return assets;
    },

    async putAsset(asset: StoredAsset): Promise<boolean> {
      const path = join(assetsFolder(asset.projectId), `${checked(asset.id)}.json`);
      return inTurn(asset.projectId, async () => {
        if (!(await readProject(asset.projectId))) return false;
        await write(path, asset);
        return true;
      });
    },

    async listLibraryEntries(): Promise<Answer<"listLibraryEntries">> {
      const { records: entries, unreadable } = await readFolder(library, records.libraryEntry);
      return { entries: entries.sort(newest), unreadable };
    },

    async putLibraryEntries(entries: CustomEntry[]): Promise<void> {
      for (const e of entries) checked(e.id);
      await inTurn("library", async () => {
        for (const e of entries) {
          // Throws when what is there cannot be read.
          await readRecord(libraryFile(e.id), records.libraryEntry);
          await write(libraryFile(e.id), e);
        }
      });
    },

    async deleteLibraryEntry(id: string): Promise<void> {
      const path = libraryFile(id);
      await inTurn("library", async () => {
        if (await readRecord(path, records.libraryEntry)) await discard(path);
      });
    },

    /** Resolves once every write asked for so far is done. */
    async settled(): Promise<void> {
      await Promise.all(queues.values());
    },
  };
}
