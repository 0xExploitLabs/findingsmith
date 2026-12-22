import { type ChildProcess, execFile, spawn } from "node:child_process";
import { once } from "node:events";
import { chmod, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { test as base, expect } from "@playwright/test";
import type { Finding } from "../../src/domain/types";

const PROGRAM = resolve("dist-server/findingsmith.mjs");

async function freePort(): Promise<number> {
  const server = createServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  server.close();
  await once(server, "close");
  if (typeof address !== "object" || !address) throw new Error("no port");
  return address.port;
}

interface ServerFile {
  port: number;
  pid: number;
  version: string;
  secret: string;
}

/** Findingsmith as installed on one computer: its data folder and its port are the test's own. */
export interface Computer {
  home: string;
  env: Record<string, string>;
  /** Runs a command to its end, and gives what it printed. */
  run: (args?: string[], program?: string) => Promise<string>;
  /** The address `findingsmith` prints for a new tab. */
  newTab: (program?: string) => Promise<string>;
  /** An AI agent's own connection: the client starts `findingsmith mcp` and talks to it over stdio. */
  agent: (env?: Record<string, string>) => Promise<Agent>;
  server: () => Promise<ServerFile>;
  /** Ends the server the way a crash does. */
  kill: () => Promise<void>;
  /** Every finding on the disk. */
  stored: () => Promise<Finding[]>;
}

export interface Agent {
  client: Client;
  call: (name: string, args: object) => Promise<{ text: string; isError: boolean; data: unknown }>;
}

export const test = base.extend<{ computer: Computer }>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright reads the fixtures a fixture needs from this pattern
  computer: async ({}, use) => {
    const home = await mkdtemp(join(tmpdir(), "findingsmith-e2e-"));
    const env = {
      ...(process.env as Record<string, string>),
      FINDINGSMITH_HOME: home,
      FINDINGSMITH_PORT: String(await freePort()),
      FINDINGSMITH_NO_OPEN: "1",
    };
    const clients: Client[] = [];
    const run = async (args: string[] = [], program = PROGRAM) =>
      (await promisify(execFile)(process.execPath, [program, ...args], { env })).stdout;
    const server = async () => JSON.parse(await readFile(join(home, "server.json"), "utf8"));
    await use({
      home,
      env,
      run,
      server,
      newTab: async (program) => {
        const address = /http:\S+/.exec(await run([], program))?.[0];
        if (!address) throw new Error("findingsmith printed no address");
        return address;
      },
      agent: async (extra) => {
        const client = new Client({ name: "test-agent", version: "1.0.0" });
        clients.push(client);
        await client.connect(
          new StdioClientTransport({
            command: process.execPath,
            args: [PROGRAM, "mcp"],
            env: { ...env, ...extra },
            stderr: "ignore",
          }),
        );
        return {
          client,
          call: async (name, args) => {
            const result = await client.callTool({ name, arguments: { ...args } });
            const text = result.content.map((c) => (c.type === "text" ? c.text : "")).join("\n");
            return { text, isError: result.isError === true, data: result.structuredContent };
          },
        };
      },
      kill: async () => {
        const { pid } = await server();
        process.kill(pid, "SIGKILL");
      },
      stored: async () => {
        const projects = join(home, "projects");
        const files = (await readdir(projects, { recursive: true })).filter((f) =>
          /findings.[^.]+\.json$/.test(f),
        );
        return Promise.all(
          files.map(async (f) => JSON.parse(await readFile(join(projects, f), "utf8"))),
        );
      },
    });
    for (const client of clients) await client.close();
    await run(["stop"]);
    await rm(home, { recursive: true, force: true });
  },
});

export { expect };

/** Stands in for the browser on Linux: `opened` lists what it was asked to open, as any user can see it. */
export async function standInBrowser(computer: Computer) {
  const bin = join(computer.home, "bin");
  const list = join(computer.home, "opened.txt");
  await mkdir(bin);
  await writeFile(join(bin, "xdg-open"), `#!/bin/sh\necho "$*" >> "${list}"\n`);
  await chmod(join(bin, "xdg-open"), 0o755);
  return {
    env: { PATH: `${bin}:${process.env.PATH}`, DISPLAY: ":0", FINDINGSMITH_NO_OPEN: "" },
    opened: async () => (await readFile(list, "utf8")).trim().split("\n"),
  };
}

/** Starts a command without waiting for it. */
export const start = (computer: Computer, args: string[]): ChildProcess =>
  spawn(process.execPath, [PROGRAM, ...args], { env: computer.env, stdio: "ignore" });

export const projectId = (data: unknown): string => (data as { project_id: string }).project_id;
