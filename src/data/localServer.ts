import {
  type Answer,
  type Ask,
  type LocalCall,
  type LocalEvent,
  type PresentAgent,
  TAB_HEADER,
} from "./localApi";
import { OutOfReach } from "./storage";

/*
 * A tab's link to the local server that served it: the secret, the calls, and
 * what the server tells of writes made elsewhere. The server can go away and
 * come back while the tab stays open: what reads waits for it, what writes
 * fails at once and is tried again by whoever holds the edit.
 */

const SECRET = "findingsmith:secret";
const EVENTS = "findingsmith:events";
const TAB = crypto.randomUUID();
/** The most characters a request may carry that outlives its page: browsers allow 64 KB, and one can take 3 bytes. */
const KEEPALIVE = 20_000;

/** How the tab stands with the server. */
export interface LinkState {
  /** "gone": the server does not answer. "locked": it does, and this tab does not have its secret. */
  link: "ok" | "gone" | "locked";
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

/** What each list last reported as unreadable, so that a repaired file is no longer named. */
const reports = new Map<string, string[]>();

export function reportUnreadable(list: string, files: string[]): void {
  if (files.join() === (reports.get(list) ?? []).join()) return;
  reports.set(list, files);
  setState({ unreadable: [...reports.values()].flat() });
}

let secret = "";
/** Read each time: another tab may have been let in since. */
function currentSecret(): string {
  try {
    secret = localStorage.getItem(SECRET) ?? secret;
  } catch {
    // Storage blocked: this tab has the secret until it is reloaded.
  }
  return secret;
}

/**
 * Trades the one-time code this page was opened with for the secret, and goes
 * on to the place it names. To run before the app reads its address.
 */
export async function enter(): Promise<void> {
  const [, code, place] = /^#code=([^&]*)&to=(\/.*)$/.exec(location.hash) ?? [];
  if (!code) return;
  // First, so the code is in neither the history nor a copied address.
  history.replaceState(null, "", `#${place}`);
  try {
    const response = await fetch("/api/session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code }),
    });
    // Used or expired: this browser may have been let in before.
    if (!response.ok) return;
    secret = (await response.json()).secret;
    localStorage.setItem(SECRET, secret);
  } catch {
    // Not there, or storage blocked: the first call finds out which.
  }
}

async function send(path: string, init: RequestInit = {}): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers: { ...init.headers, authorization: `Bearer ${currentSecret()}`, [TAB_HEADER]: TAB },
    });
  } catch {
    void untilBack("gone");
    throw new OutOfReach();
  }
  if (response.status === 401) {
    void untilBack("locked");
    throw new OutOfReach();
  }
  return response;
}

/** Asks the server for something. Rejects at once with `OutOfReach` when it is not there. */
export async function ask<K extends LocalCall>(name: K, what: Ask<K>): Promise<Answer<K>> {
  const body = JSON.stringify(what);
  const response = await send(`/api/${name}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
    // A page on its way out may not live to see a normal request through.
    keepalive: document.visibilityState === "hidden" && body.length < KEEPALIVE,
  });
  let answer: Answer<K> & { error?: string };
  try {
    answer = await response.json();
  } catch {
    void untilBack("gone");
    throw new OutOfReach();
  }
  if (!response.ok) throw new Error(answer.error);
  return answer;
}

/** The same for what only reads: waits while the server is away, and asks again once it is back. */
export async function read<K extends LocalCall>(name: K, what: Ask<K>): Promise<Answer<K>> {
  for (;;) {
    try {
      return await ask(name, what);
    } catch (error) {
      if (!(error instanceof OutOfReach)) throw error;
      await back;
    }
  }
}

const returns = new Set<() => void>();

/** Runs `then` each time the server is back after it was away. Returns what stops it. */
export function onReturn(then: () => void): () => void {
  returns.add(then);
  return () => returns.delete(then);
}

/** Resolves when the server is back; undefined while it is not known to be away. */
let back: Promise<void> | undefined;
/** Ends the pause between two tries. */
let tryNow = () => {};

function untilBack(why: LinkState["link"]): Promise<void> {
  back ??= (async () => {
    let now = why;
    for (let tries = 0; ; tries++) {
      // A server that is only being replaced is back before anyone needs to hear of it.
      if (tries > 1 || now === "locked") setState({ link: now });
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, tries < 5 ? 300 : 1000);
        tryNow = () => {
          clearTimeout(timer);
          resolve();
        };
      });
      now = await reach();
      if (now === "ok") break;
    }
    back = undefined;
    setState({ link: "ok" });
    for (const then of returns) then();
  })();
  return back;
}

async function reach(): Promise<LinkState["link"]> {
  try {
    const { status } = await fetch("/api/ping", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${currentSecret()}` },
      body: "{}",
    });
    return status === 200 ? "ok" : status === 401 ? "locked" : "gone";
  } catch {
    return "gone";
  }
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
  const { agents } = await read("listAgents", {});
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
    tryNow();
    // Whatever was written while nobody listened.
    for (const watching of projectWatchers.values()) for (const then of watching) then();
  } else {
    if (event.by === TAB) return;
    for (const then of projectWatchers.get(event.projectId) ?? []) then();
  }
  for (const then of listWatchers) then();
}

/**
 * Listens to the server for as long as the page is open. A browser allows only
 * six connections to one address, so of all the tabs one listens at a time and
 * passes on what it hears; when it closes, another takes over.
 */
export function listen(): void {
  const tabs = new BroadcastChannel(EVENTS);
  tabs.addEventListener("message", (e: MessageEvent<LocalEvent>) => hear(e.data));
  // Another tab was let in, and this one with it.
  window.addEventListener("storage", (e) => {
    if (e.key === SECRET) tryNow();
  });
  document.addEventListener("visibilitychange", () => tryNow());
  // Another tab may have the stream already, and nothing to pass on for a while.
  void findAgents();

  const follow = async () => {
    const response = await send("/api/events?as=tab");
    const lines = response.body?.pipeThrough(new TextDecoderStream()).getReader();
    if (!response.ok || !lines) return;
    let rest = "";
    for (;;) {
      const { done, value } = await lines.read();
      if (done) return;
      const whole = (rest + value).split("\n");
      rest = whole.pop() ?? "";
      for (const line of whole) {
        if (!line) continue;
        const event: LocalEvent = JSON.parse(line);
        hear(event);
        tabs.postMessage(event);
      }
    }
  };
  void navigator.locks.request(EVENTS, async () => {
    for (;;) {
      await follow().catch(() => {});
      await untilBack("gone");
    }
  });
}
