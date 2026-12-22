import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SETUP_PATH, setupPrompt } from "./prompt";

const root = new URL("../../../", import.meta.url);
const file = new URL(`public${SETUP_PATH}`, root);
const page = () => readFileSync(file, "utf8");

/** What every agent is told to start. */
const SERVER = {
  command: "npx",
  args: ["--fetch-retries=0", "-y", "@0xexploitlabs/findingsmith@latest", "mcp"],
};

describe("the setup sentence", () => {
  it("is one line that points at a page the site has", () => {
    const sentence = setupPrompt("https://findingsmith.0xexploitlabs.org");
    expect(sentence).toContain("https://findingsmith.0xexploitlabs.org/agent-setup/prompt.md ");
    expect(sentence).not.toContain("\n");
    expect(existsSync(file)).toBe(true);
  });
});

describe("the setup page", () => {
  it("asks for the Node.js version the package needs", () => {
    const { engines } = JSON.parse(readFileSync(new URL("package.json", root), "utf8"));
    const major = /^>=(\d+)$/.exec(engines.node)?.[1];
    expect(major).toBeDefined();
    expect(page()).toContain(`needs Node.js ${major} or later`);
  });

  it("says in words and in its example to start the same server", () => {
    const example = /```json\n([\s\S]*?)```/.exec(page())?.[1];
    expect(JSON.parse(example ?? "")).toEqual({ mcpServers: { findingsmith: SERVER } });
    expect(page()).toContain(`Command: \`${SERVER.command}\``);
    expect(page()).toContain(`Arguments: ${SERVER.args.map((arg) => `\`${arg}\``).join(", ")}`);
  });
});
