import type { LocalEvent, PresentAgent } from "./localApi";
import {
  ask,
  checkNow,
  follow,
  type LinkStatus,
  lost,
  onceThere,
  onLinkStatus,
  TAB,
} from "./localLink";

/*
 * What a tab knows of the local server that served it, and what the server
 * tells of writes made elsewhere. How it is reached is localLink.ts's.
 */

const EVENTS = "findingsmith:events";

/** How the tab stands with the server. */
export interface LinkState {
  link: LinkStatus;
  /** A newer version runs than the one this page came from. */
  outdated: boolean;
  /** Files the server could not read, and left as they are. */
  unreadable: string[];
}

let state: LinkState = { link: "ok", outdated: false, unreadable: [] };
const watchers = new Set<() => void>();

export const linkState = (): LinkState => state;

export function onLinkState(then: () => void): () => void {
  watchers.add(then);
  return () => watchers.delete(then);
}

function setState(change: Partial<LinkState>): void {
  state = { ...state, ...change };
  for (const then of watchers) then();
}
onLinkStatus((link) => setState({ link }));

/** What each list last reported as unreadable, so that a repaired file is no longer named. */
const reports = new Map<string, string[]>();

export function reportUnreadable(list: string, files: string[]): void {
  if (files.join() === (reports.get(list) ?? []).join()) return;
  reports.set(list, files);
  setState({ unreadable: [...reports.values()].flat() });
}

const projectWatchers = new Map<string, Set<() => void>>();
const listWatchers = new Set<() => void>();

export function onWritten(projectId: string, then: () => void): () => void {
  const watching = projectWatchers.get(projectId) ?? new Set();
  projectWatchers.set(projectId, watching.add(then));
  return () => watching.delete(then);
}

export function onAnyWritten(then: () => void): () => void {
  listWatchers.add(then);
  return () => listWatchers.delete(then);
}

/** What a tab hears of the agents: those that are there, then what each does, until it leaves. */
export type AgentEvent =
  { kind: "here"; agents: PresentAgent[] } | Extract<LocalEvent, { kind: "step" | "left" }>;

const agentWatchers = new Set<(event: AgentEvent) => void>();

export function onAgents(then: (event: AgentEvent) => void): () => void {
  agentWatchers.add(then);
  return () => agentWatchers.delete(then);
}

const tellOfAgents = (event: AgentEvent) => {
  for (const then of agentWatchers) then(event);
};

/** Who came or left while this tab did not listen. */
async function findAgents(): Promise<void> {
  const { agents } = await onceThere(() => ask("listAgents", {}));
  tellOfAgents({ kind: "here", agents });
}

let version: string | undefined;

function hear(event: LocalEvent): void {
  if (event.kind === "step" || event.kind === "left") {
    tellOfAgents(event);
    return;
  }
  if (event.kind === "connected") {
    void findAgents();
    version ??= event.version;
    if (event.version !== version) setState({ outdated: true });
    checkNow();
    // Whatever was written while nobody listened.
    for (const watching of projectWatchers.values()) for (const then of watching) then();
  } else {
    if (event.by === TAB) return;
    for (const then of projectWatchers.get(event.projectId) ?? []) then();
  }
  for (const then of listWatchers) then();
}

/** What the tab that listens passes on: what it hears, and that it hears nothing any more. */
type Passed = LocalEvent | { kind: "lost" };

/**
 * Listens to the server for as long as the page is open. A browser allows only
 * six connections to one address, so of all the tabs one listens at a time and
 * passes on what it hears; when it closes, another takes over.
 */
export function listen(): void {
  const tabs = new BroadcastChannel(EVENTS);
  const pass = (event: Passed) => tabs.postMessage(event);
  tabs.addEventListener("message", ({ data }: MessageEvent<Passed>) => {
    if (data.kind === "lost") void lost();
    else hear(data);
  });
  document.addEventListener("visibilitychange", checkNow);
  // Another tab may have the stream already, and nothing to pass on for a while.
  void findAgents();
  void navigator.locks.request(EVENTS, async () => {
    for (;;) {
      await follow((event) => {
        hear(event);
        pass(event);
      }).catch(() => {});
      pass({ kind: "lost" });
      await lost();
    }
  });
}
