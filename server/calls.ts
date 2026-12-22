import { z } from "zod";
import type {
  AddedFinding,
  Agent,
  AgentStep,
  Answer,
  Ask,
  LocalCall,
  PresentAgent,
} from "../src/data/localApi";
import { findingRef } from "../src/domain/numbering";
import { PROPERTIES, SEVERITIES } from "../src/domain/types";
import * as records from "./records";
import type { Store } from "./store";

export const MB = 1024 * 1024;
/** The size limits of a request's body: one record or a few, an image, a whole project with its images. */
export const LIMIT = { records: 16 * MB, image: 64 * MB, project: 256 * MB };

/** Who makes a call: a tab, by the ID it gives itself, an agent, or neither. */
export type Caller = { kind: "tab"; id: string } | { kind: "agent"; agent: Agent } | null;

interface Handler<K extends LocalCall> {
  ask: z.ZodType<Ask<K>>;
  /** The most bytes the request may have. `LIMIT.records` when it is not given. */
  limit?: number;
  run(ask: Ask<K>, by: Caller): Promise<Answer<K>>;
}

export type Calls = { [K in LocalCall]: Handler<K> };

/** What the calls need of the server they are made to. */
export interface Host {
  /** Tells every tab and agent there. */
  written(projectId: string, by: Caller): void;
  /** Tells what an agent did, before the `written` of it. Nothing to tell when the caller is not one. */
  step(by: Caller, step: AgentStep): void;
  agents(): PresentAgent[];
  /** The data folder's key. */
  key: string;
  /** A one-time code for a new tab; null when `unlessOpen` and one is open or on its way. */
  newCode(unlessOpen: boolean): string | null;
  stop(): void;
}

/** Where an agent's step on a finding was. */
const placeOf = ({ finding, project }: AddedFinding) => ({
  projectId: finding.projectId,
  project: project.name,
  findingId: finding.id,
  ref: findingRef(project.idPrefix, finding.number),
});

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
        server.step(by, { kind: "project", projectId: project.id, project: project.name });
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
        base: z
          .object({ project: records.project.nullable(), findings: z.array(records.finding) })
          .optional(),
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
        }),
      }),
      run: async ({ projectId, id, draft }, by) => {
        const added = await store.addFinding(projectId, id, draft);
        if (added) {
          server.step(by, { kind: "finding", ...placeOf(added) });
          server.written(projectId, by);
        }
        return { added };
      },
    },
    writeSection: {
      ask: z.object({
        projectId: records.id,
        ref: z.string(),
        findingId: records.id.optional(),
        title: z.string(),
        text: z.string(),
        revision: z.string().optional(),
      }),
      run: async (section, by) => {
        const answer = await store.writeSection(section);
        if (answer.kind === "written") {
          const { title, text } = section;
          server.step(by, {
            kind: "section",
            ...placeOf(answer),
            title,
            length: text.trim().length,
          });
          server.written(section.projectId, by);
        }
        return answer;
      },
    },
    listAgents: { ask: nothing, run: async () => ({ agents: server.agents() }) },
    newTab: {
      ask: z.object({ unlessOpen: z.boolean() }),
      run: async ({ unlessOpen }) => ({ code: server.newCode(unlessOpen) }),
    },
    key: { ask: nothing, run: async () => ({ key: server.key }) },
    stop: {
      ask: nothing,
      run: async () => {
        server.stop();
        return {};
      },
    },
  };
}
