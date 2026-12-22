import type { Agent, AgentStep, PresentAgent } from "../src/data/localApi";

/** The most characters of an agent's name that are shown. */
export const NAME_LENGTH = 40;

/** Turns "claude-code" into "Claude Code". A name that is already written out stays as it is. */
function spelledOut(name: string): string {
  if (/[\sA-Z]/.test(name)) return name;
  return name
    .split(/[-_.]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/**
 * What to call an agent, from what its MCP client says of itself. Anybody can
 * write that text, so nothing is left in it that could pass for more than a
 * short name: no line breaks, no invisible characters, none that turn the
 * direction of the text around it.
 */
export function agentName(client: { name?: string; title?: string } | undefined): string {
  const clean = (text = "") => text.replace(/\s+/g, " ").replace(/\p{C}/gu, "").trim();
  const name =
    clean(client?.title) ||
    spelledOut(clean(client?.name).replace(/[-_. ]+(mcp[-_. ]*)?client$/i, ""));
  const short = [...name].slice(0, NAME_LENGTH).join("").trim();
  return short || "An agent";
}

/**
 * The agents that are there: those with an open stream, by the ID each
 * `findingsmith mcp` gives itself. One is listed from its first step on.
 */
export function trackAgents() {
  const open = new Map<string, number>();
  const seen = new Map<string, PresentAgent>();
  return {
    list: (): PresentAgent[] => [...seen.values()],

    /** Its stream was opened. */
    came(id: string): void {
      open.set(id, (open.get(id) ?? 0) + 1);
    },

    /** Its stream was closed. True when the agent was listed, and is no longer. */
    left(id: string): boolean {
      const streams = (open.get(id) ?? 0) - 1;
      if (streams > 0) {
        open.set(id, streams);
        return false;
      }
      open.delete(id);
      return seen.delete(id);
    },

    /** Notes what an agent did. False for one that is not there: nothing would tell when it leaves. */
    did(agent: Agent, last: AgentStep): boolean {
      if (!open.has(agent.id)) return false;
      seen.set(agent.id, { ...agent, last });
      return true;
    },
  };
}
