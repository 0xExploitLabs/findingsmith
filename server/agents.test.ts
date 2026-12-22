import { describe, expect, it } from "vitest";
import type { AgentStep } from "../src/data/localApi";
import { agentName, trackAgents } from "./agents";

describe("an agent's name", () => {
  it.each([
    [{ name: "claude-code", title: "Claude Code" }, "Claude Code"],
    [{ name: "claude-code" }, "Claude Code"],
    [{ name: "codex-mcp-client" }, "Codex"],
    [{ name: "Visual Studio Code" }, "Visual Studio Code"],
    [{ name: "opencode" }, "Opencode"],
    [undefined, "An agent"],
    [{ name: " \n " }, "An agent"],
  ])("%j is shown as %s", (client, shown) => {
    expect(agentName(client)).toBe(shown);
  });

  it("is short, on one line, and cannot turn the text around it", () => {
    expect(agentName({ name: "x".repeat(5000) })).toHaveLength(40);
    expect(agentName({ name: "Eve\u202E\u0000\r\n\u200Bof  here" })).toBe("Eve of here");
    expect(agentName({ name: "a", title: "😀".repeat(50) })).toBe("😀".repeat(40));
  });
});

describe("the agents that are there", () => {
  const step: AgentStep = { kind: "project", projectId: "p", project: "Shop" };
  const ann = { id: "a", name: "Ann" };

  it("are listed from their first step until their last stream closes", () => {
    const agents = trackAgents();
    agents.came("a");
    expect(agents.list()).toEqual([]);
    expect(agents.did(ann, step)).toBe(true);
    expect(agents.list()).toEqual([{ ...ann, last: step }]);
    agents.came("a");
    expect(agents.left("a")).toBe(false);
    expect(agents.left("a")).toBe(true);
    expect(agents.list()).toEqual([]);
  });

  it("do not include one without a stream, which nobody would see leave", () => {
    const agents = trackAgents();
    expect(agents.did(ann, step)).toBe(false);
    expect(agents.list()).toEqual([]);
    agents.came("a");
    expect(agents.left("a")).toBe(false);
  });
});
