import { z } from "zod";
import type { Answer, Ask, LocalCall } from "../src/data/localApi";
import { PROPERTIES, SEVERITIES } from "../src/domain/types";
import * as records from "./records";
import type { Store } from "./store";

export const MB = 1024 * 1024;
/** The size limits of a request's body: one record or a few, an image, a whole project with its images. */
export const LIMIT = { records: 16 * MB, image: 64 * MB, project: 256 * MB };

interface Handler<K extends LocalCall> {
  ask: z.ZodType<Ask<K>>;
  /** The most bytes the request may have. `LIMIT.records` when it is not given. */
  limit?: number;
  /** `by` is the tab that asks; null for an agent. */
  run(ask: Ask<K>, by: string | null): Promise<Answer<K>>;
}

export type Calls = { [K in LocalCall]: Handler<K> };

/** What the calls need of the server they are made to. */
export interface Host {
  /** Tells every tab and agent there. */
  written(projectId: string, by: string | null): void;
  /** A one-time code for a new tab; null when `unlessOpen` and one is open or on its way. */
  newCode(unlessOpen: boolean): string | null;
  stop(): void;
}

/** What each call of `LocalApi` takes, and what it does. Who may call is http.ts's to decide. */
export function createCalls(store: Store, server: Host): Calls {
  const inProject = z.object({ projectId: records.id });
  const nothing = z.object({});
  return {
    listProjects: { ask: nothing, run: () => store.listProjects() },
    getProject: {
      ask: inProject,
      run: async ({ projectId }) => ({ project: (await store.getProject(projectId)) ?? null }),
    },
    putProject: {
      ask: z.object({ project: records.project }),
      run: async ({ project }, by) => {
        await store.putProject(project);
        server.written(project.id, by);
        return {};
      },
    },
    putProjectBundle: {
      ask: z.object({
        project: records.project,
        findings: z.array(records.finding),
        assets: z.array(records.asset),
      }),
      limit: LIMIT.project,
      run: async ({ project, findings, assets }, by) => {
        await store.putProjectBundle(project, findings, assets);
        server.written(project.id, by);
        return {};
      },
    },
    saveEdits: {
      ask: z.object({
        projectId: records.id,
        project: records.project.nullable(),
        findings: z.array(records.finding),
        onlyNewer: z.boolean().optional(),
      }),
      run: async (edits, by) => {
        const { kept, changed } = await store.saveEdits(edits);
        // The tab that wrote reads it again too when it was stored otherwise than it was sent.
        if (kept) server.written(edits.projectId, changed ? null : by);
        return { kept };
      },
    },
    renameProject: {
      ask: z.object({ projectId: records.id, name: z.string() }),
      run: async ({ projectId, name }, by) => {
        const kept = await store.renameProject(projectId, name);
        if (kept) server.written(projectId, by);
        return { kept };
      },
    },
    deleteProject: {
      ask: inProject,
      run: async ({ projectId }, by) => {
        await store.deleteProject(projectId);
        server.written(projectId, by);
        return {};
      },
    },
    listFindings: { ask: inProject, run: ({ projectId }) => store.listFindings(projectId) },
    deleteFindings: {
      ask: z.object({ projectId: records.id, ids: z.array(records.id) }),
      run: async ({ projectId, ids }, by) => {
        await store.deleteFindings(projectId, ids);
        server.written(projectId, by);
        return {};
      },
    },
    getAsset: {
      ask: z.object({ id: records.id }),
      run: async ({ id }) => ({ asset: await store.getAsset(id) }),
    },
    listAssets: {
      ask: inProject,
      run: async ({ projectId }) => ({ assets: await store.listAssets(projectId) }),
    },
    putAsset: {
      ask: z.object({ asset: records.asset }),
      limit: LIMIT.image,
      run: async ({ asset }) => ({ kept: await store.putAsset(asset) }),
    },
    listLibraryEntries: { ask: nothing, run: () => store.listLibraryEntries() },
    putLibraryEntries: {
      ask: z.object({ entries: z.array(records.libraryEntry) }),
      run: async ({ entries }) => {
        await store.putLibraryEntries(entries);
        return {};
      },
    },
    deleteLibraryEntry: {
      ask: z.object({ id: records.id }),
      run: async ({ id }) => {
        await store.deleteLibraryEntry(id);
        return {};
      },
    },
    addFinding: {
      ask: z.object({
        projectId: records.id,
        id: records.id,
        draft: z.object({
          title: z.string().optional(),
          cvss: z.string().optional(),
          manualSeverity: z.enum(SEVERITIES).optional(),
          cwe: z.string().optional(),
          cve: z.string().optional(),
          assets: z.array(z.string()).optional(),
          properties: z.array(z.enum(PROPERTIES)).optional(),
          body: z.string().optional(),
        }),
      }),
      run: async ({ projectId, id, draft }, by) => {
        const added = await store.addFinding(projectId, id, draft);
        if (added) server.written(projectId, by);
        return { added };
      },
    },
    newTab: {
      ask: z.object({ unlessOpen: z.boolean() }),
      run: async ({ unlessOpen }) => ({ code: server.newCode(unlessOpen) }),
    },
    ping: { ask: nothing, run: async () => ({}) },
    stop: {
      ask: nothing,
      run: async () => {
        server.stop();
        return {};
      },
    },
  };
}
