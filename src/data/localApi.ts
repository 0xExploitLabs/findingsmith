import type { Asset, Finding, Project } from "../domain/types";
import type { CustomEntry } from "./myLibrary";
import type { EditBase } from "./storage";

/*
 * What the local server (server/) answers, to the app in a tab and to
 * `findingsmith mcp`. Each call is `POST /api/<name>` with its argument as
 * JSON, and needs the secret in an `Authorization: Bearer` header. Three
 * addresses stand apart:
 *
 * - `GET /api/events` keeps an open stream of `LocalEvent`s, a line of JSON
 *   each, and tells the server that a tab (`?as=tab`) or an agent
 *   (`?as=agent&id=`) is there.
 * - `POST /api/session` gives the secret for a one-time code.
 * - `GET /api/hello?challenge=` proves that this is the server, without either
 *   side sending what it knows. See localProof.ts.
 */

/** What the server answers to a challenge. */
export interface Hello {
  version: string;
  /** Names this run of the server: its secret is made from it and the key. */
  run: string;
  /** For who knows the data folder's key: a tab that was let in before, or another program of the owner's. */
  byKey: string;
  /** For who knows only this run's secret: a page just loaded. */
  bySecret: string;
}

/** Set by the local server on the <html> of the page it serves: the app keeps its projects there. */
export const LOCAL_MARK = "data-local";

/** Names the tab a write comes from, so that tab is not told of its own write. */
export const TAB_HEADER = "x-findingsmith-tab";

/** Names the agent a call comes from: an `Agent` as JSON, percent-encoded. */
export const AGENT_HEADER = "x-findingsmith-agent";

/** An image as a project file holds it: its bytes as a data URL. */
export interface StoredAsset extends Omit<Asset, "blob"> {
  data: string;
}

/** An AI agent, for as long as its `findingsmith mcp` runs. */
export interface Agent {
  id: string;
  /** What its program calls itself, made fit to show: "Claude Code". */
  name: string;
}

/** One thing an agent did to a report, in words the app can show without reading the report. */
export type AgentStep = {
  projectId: string;
  /** The report's name. */
  project: string;
} & (
  | { kind: "project" }
  | { kind: "finding"; findingId: string; ref: string }
  | {
      kind: "section";
      findingId: string;
      ref: string;
      /** The section's heading. */
      title: string;
      /** How many characters were written. */
      length: number;
    }
);

/** An agent that is there, and the last thing it did. */
export interface PresentAgent extends Agent {
  last: AgentStep;
}

/** What an agent says of a new finding. The rest is the server's: its number, its place, its dates. */
export type FindingDraft = Partial<
  Pick<Finding, "title" | "cvss" | "manualSeverity" | "cwe" | "cve" | "assets" | "properties">
>;

export interface AddedFinding {
  finding: Finding;
  /** Changes whenever what an agent can read or write of the finding does. */
  revision: string;
  project: Pick<Project, "name" | "idPrefix">;
}

/** What became of a section an agent wrote. */
export type SectionAnswer =
  | ({ kind: "written" } & AddedFinding)
  /** It holds `text`, and the agent did not say that it knows the finding as it is now. */
  | ({ kind: "taken"; text: string } & AddedFinding)
  /** The ID is not, or no longer, that of the finding that was meant. These are all there are. */
  | { kind: "otherFinding"; findings: FindingName[] }
  | { kind: "noProject" };

export interface FindingName {
  id: string;
  /** Its ID as the report prints it now: "F-001". */
  ref: string;
  title: string;
}

export interface LocalApi {
  /** `unreadable` names files that were left as they are because they could not be read. */
  listProjects(ask: object): { projects: Project[]; unreadable: string[] };
  getProject(ask: { projectId: string }): { project: Project | null };
  putProject(ask: { project: Project }): object;
  putProjectBundle(ask: { project: Project; findings: Finding[]; assets: StoredAsset[] }): object;
  saveEdits(ask: {
    projectId: string;
    project: Project | null;
    findings: Finding[];
    /** What the edit started from: what was written elsewhere since is merged with it. */
    base?: EditBase;
    /** Leaves out records that were deleted, or that a person has edited later than these. */
    onlyNewer?: boolean;
  }): { kept: boolean };
  renameProject(ask: { projectId: string; name: string }): { kept: boolean };
  deleteProject(ask: { projectId: string }): object;
  listFindings(ask: { projectId: string }): { findings: Finding[]; unreadable: string[] };
  deleteFindings(ask: { projectId: string; ids: string[] }): object;
  getAsset(ask: { id: string }): { asset: StoredAsset | null };
  listAssets(ask: { projectId: string }): { assets: StoredAsset[] };
  putAsset(ask: { asset: StoredAsset }): { kept: boolean };
  listLibraryEntries(ask: object): { entries: CustomEntry[]; unreadable: string[] };
  putLibraryEntries(ask: { entries: CustomEntry[] }): object;
  deleteLibraryEntry(ask: { id: string }): object;

  /**
   * Adds an agent's finding with the next free number. The agent's process
   * picks `id`, so asking again after a lost answer adds nothing twice.
   */
  addFinding(ask: { projectId: string; id: string; draft: FindingDraft }): {
    added: AddedFinding | null;
  };
  /**
   * Writes the text under one heading of a finding. It is named by its ID as
   * the report prints it, which changes when the tester renumbers, so nothing is
   * written unless `findingId` says that the same finding is meant. Text that is
   * there already is replaced only when `revision` is the finding's own.
   */
  writeSection(ask: {
    projectId: string;
    ref: string;
    findingId?: string;
    title: string;
    text: string;
    revision?: string;
  }): SectionAnswer;
  /** The agents that are there and have done something, and the last thing each did. */
  listAgents(ask: object): { agents: PresentAgent[] };
  /** A one-time code for opening a tab; none when `unlessOpen` and a tab is open, or on its way. */
  newTab(ask: { unlessOpen: boolean }): { code: string | null };
  /**
   * The data folder's key, for a tab that has proved it knows the secret. A tab
   * keeps it in memory only: with it, it knows the next run of the server.
   */
  key(ask: object): { key: string };
  /** Finishes the writes under way, then exits. */
  stop(ask: object): object;
}

export type LocalCall = keyof LocalApi;
export type Ask<K extends LocalCall> = Parameters<LocalApi[K]>[0];
export type Answer<K extends LocalCall> = ReturnType<LocalApi[K]>;

export type LocalEvent =
  /** The first line of every stream. */
  | { kind: "connected"; version: string }
  /** Something was written to a project, or it was deleted. `by` is the tab that did, null for an agent. */
  | { kind: "written"; projectId: string; by: string | null }
  /** An agent did something. Told just before the "written" that brings it. */
  | { kind: "step"; agent: Agent; step: AgentStep }
  /** An agent's session ended. */
  | { kind: "left"; agentId: string };
