import { useSyncExternalStore } from "react";
import type { AgentStep, PresentAgent } from "../data/localApi";
import { type AgentEvent, onAgents } from "../data/localServer";

/*
 * What the AI agents do, at a pace a person can watch. The server tells of a
 * step when it is done and stored. Here each agent's steps are played one
 * after another: that is only what the screen shows of them, never what the
 * report holds.
 *
 * It also holds whether this tab follows: goes where the agent works. The
 * tester's first click, key or scroll ends that, and only they take it up again.
 */

/** How long a step is shown, in milliseconds. */
const FINDING = { least: 450, most: 900 };
const SECTION = { least: 500, most: 2000, perCharacter: 4 };
/** Steps that wait to be shown. An agent further ahead than this is caught up with at once. */
const WAITING = 10;
/** An agent is at work until this long after its last step. */
const AT_WORK = 30_000;

const FOLLOWING = "findingsmith:following";

/** An agent as the screen shows it. */
export interface AgentAtWork extends PresentAgent {
  /** The step on show, or null between two. */
  doing: AgentStep | null;
  /** It did something in the last half minute. */
  atWork: boolean;
}

export interface AgentsView {
  agents: AgentAtWork[];
  /** The one to speak of first: the one this tab follows, or else the last to do something. */
  lead: AgentAtWork | null;
  following: boolean;
  /** Where this tab is to be; null when it does not follow, or nothing has happened yet. */
  place: AgentStep | null;
}

/** A section whose text is shown as if it were being typed. */
export interface SectionWriting {
  /** Its heading. */
  title: string;
  /** How much of it is on show, from 0 to 1. */
  shown: number;
  /** Who writes it; null while it waits its turn. */
  by: string | null;
}

interface Worker {
  agent: PresentAgent;
  waiting: AgentStep[];
  doing: { step: AgentStep; started: number; lasts: number } | null;
  /** The last step that was put on show here. */
  place: AgentStep | null;
  /** When it last did something. */
  acted: number;
  timer?: ReturnType<typeof setTimeout>;
}

let workers: Worker[] = [];
let following = readFollowing();
let followed: string | null = null;
/** Steps whose text is shown whole: the tester edits there, or could not see it typed. */
const whole = new WeakSet<AgentStep>();

function readFollowing(): boolean {
  try {
    return sessionStorage.getItem(FOLLOWING) !== "no";
  } catch {
    // Storage blocked, or no browser at all.
    return true;
  }
}

const isAtWork = (w: Worker) => Date.now() - w.acted < AT_WORK;

const NOBODY: AgentsView = { agents: [], lead: null, following: true, place: null };
let view = NOBODY;
const listeners = new Set<() => void>();

function publish(): void {
  const shown = workers.map((w) => ({
    ...w.agent,
    doing: w.doing?.step ?? null,
    atWork: isAtWork(w),
  }));
  const last = workers.reduce<Worker | null>((a, b) => (a && a.acted >= b.acted ? a : b), null);
  const lead = (following && workers.find((w) => w.agent.id === followed)) || last;
  view = {
    agents: shown,
    lead: shown.find((a) => a.id === lead?.agent.id) ?? null,
    following,
    place: following ? (lead?.place ?? null) : null,
  };
  for (const then of listeners) then();
}

function subscribe(then: () => void): () => void {
  listeners.add(then);
  return () => listeners.delete(then);
}

export function useAgents(): AgentsView {
  return useSyncExternalStore(
    subscribe,
    () => view,
    () => NOBODY,
  );
}

/** How long a step stays on show: shorter the more wait behind it. */
function lengthOf(step: AgentStep, waiting: number): number {
  const { least, most } = step.kind === "section" ? SECTION : FINDING;
  const full =
    step.kind === "section"
      ? Math.min(most, Math.max(least, step.length * SECTION.perCharacter))
      : most;
  return Math.max(least, full / (1 + waiting));
}

/** Puts an agent's next step on show, and the one after it when that has had its time. */
function next(w: Worker): void {
  clearTimeout(w.timer);
  const step = w.waiting.shift();
  w.doing = null;
  if (step) {
    const lasts = lengthOf(step, w.waiting.length);
    w.doing = { step, started: performance.now(), lasts };
    w.place = step;
    const current = workers.find((other) => other.agent.id === followed);
    if (!current || !isAtWork(current)) followed = w.agent.id;
    w.timer = setTimeout(() => next(w), lasts);
  } else w.timer = setTimeout(publish, AT_WORK);
  publish();
}

/** Ends what is on show and waits: nobody sees it. */
function skip(w: Worker): void {
  for (const step of w.waiting) whole.add(step);
  if (w.doing) whole.add(w.doing.step);
  w.waiting = w.waiting.slice(-1);
  next(w);
}

const newWorker = (agent: PresentAgent, acted: number): Worker => ({
  agent,
  waiting: [],
  doing: null,
  place: null,
  acted,
});

function hear(event: AgentEvent): void {
  switch (event.kind) {
    case "here":
      for (const w of workers) {
        if (!event.agents.some((a) => a.id === w.agent.id)) clearTimeout(w.timer);
      }
      workers = event.agents.map(
        (agent) => workers.find((w) => w.agent.id === agent.id) ?? newWorker(agent, 0),
      );
      publish();
      return;
    case "left":
      clearTimeout(workers.find((w) => w.agent.id === event.agentId)?.timer);
      workers = workers.filter((w) => w.agent.id !== event.agentId);
      publish();
      return;
    case "step": {
      const { step } = event;
      const agent = { ...event.agent, last: step };
      let w = workers.find((other) => other.agent.id === agent.id);
      if (w) w.agent = agent;
      else {
        w = newWorker(agent, 0);
        workers = [...workers, w];
      }
      w.acted = Date.now();
      // The same section again: what was there before is gone, and not typed any more.
      if (step.kind === "section") {
        for (const old of stepsOf(step.findingId)) if (old.title === step.title) whole.add(old);
      }
      w.waiting.push(step);
      for (const late of w.waiting.splice(0, w.waiting.length - WAITING)) whole.add(late);
      if (document.visibilityState === "hidden") skip(w);
      else if (w.doing) publish();
      else next(w);
      return;
    }
    default:
      event satisfies never;
  }
}

/** The sections of a finding that are on show or wait for it. */
function stepsOf(findingId: string) {
  return workers
    .flatMap((w) => [...(w.doing ? [w.doing.step] : []), ...w.waiting])
    .filter((s) => s.kind === "section")
    .filter((s) => s.findingId === findingId);
}

/** The sections of a finding whose text is not all on show yet, for the editor that shows it. */
export function writingIn(findingId: string) {
  return {
    subscribe,
    following: () =>
      view.place !== null && "findingId" in view.place && view.place.findingId === findingId,
    read(): SectionWriting[] {
      const now = performance.now();
      return stepsOf(findingId)
        .filter((step) => !whole.has(step))
        .map((step) => {
          const w = workers.find((w) => w.doing?.step === step);
          return w?.doing
            ? {
                title: step.title,
                shown: Math.min(1, (now - w.doing.started) / w.doing.lasts),
                by: w.agent.name,
              }
            : { title: step.title, shown: 0, by: null };
        });
    },
  };
}
export type WritingSource = ReturnType<typeof writingIn>;

/** Shows a finding's text whole: the tester edits it. */
export function showWhole(findingId: string): void {
  const typed = stepsOf(findingId).filter((step) => !whole.has(step));
  if (typed.length === 0) return;
  for (const step of typed) whole.add(step);
  publish();
}

function setFollowing(on: boolean): void {
  if (following === on) return;
  following = on;
  try {
    // Kept through a reload, which must not move a tab the tester works in.
    sessionStorage.setItem(FOLLOWING, on ? "yes" : "no");
  } catch {
    // Storage blocked: it holds until the tab is reloaded.
  }
  publish();
}

/** Goes where the agent that is spoken of works, and stays with it. */
export function follow(): void {
  const lead = workers.find((w) => w.agent.id === view.lead?.id);
  if (!lead) return;
  followed = lead.agent.id;
  lead.place ??= lead.agent.last;
  setFollowing(true);
}

const MODIFIERS = new Set(["Alt", "AltGraph", "Control", "Fn", "Meta", "Shift"]);

/** Starts listening to the agents, and to the tester. To run once, before the server is listened to. */
export function watchAgents(): void {
  onAgents(hear);
  const stop = () => setFollowing(false);
  const opts = { capture: true, passive: true };
  for (const type of ["pointerdown", "wheel", "touchmove"]) {
    window.addEventListener(type, stop, opts);
  }
  window.addEventListener("keydown", (e) => !MODIFIERS.has(e.key) && stop(), opts);
  // Back, forward, or an address typed by hand. The app's own steps do not say this.
  window.addEventListener("popstate", stop);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") for (const w of workers) if (w.doing) skip(w);
  });
}
