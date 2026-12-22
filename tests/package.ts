/*
 * Tries the packed npm package as a tester gets it: installed in an empty
 * folder and started with npx, by hand and by an MCP client.
 *
 *     pnpm pack --out findingsmith.tgz
 *     pnpm try:package findingsmith.tgz
 */
import assert from "node:assert/strict";
import { exec } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { z } from "zod";

const NAME = "@0xexploitlabs/findingsmith";
const serverFile = z.object({ port: z.number(), pid: z.number() });

const [tarball] = process.argv.slice(2);
if (!tarball) throw new Error("Name the packed file: pnpm try:package findingsmith.tgz");

const root = await mkdtemp(join(tmpdir(), "findingsmith-package-"));
// Many a Windows user has a space in the name of their folder.
const folder = join(root, "A tester");
const home = join(root, "data folder");
const env = {
  ...(process.env as Record<string, string>),
  FINDINGSMITH_HOME: home,
  FINDINGSMITH_NO_OPEN: "1",
  npm_config_cache: join(root, "npm cache"),
};

/** Runs a command as it is typed in a terminal, and gives what it printed. */
const type = async (command: string) =>
  (await promisify(exec)(command, { cwd: folder, env })).stdout;
const findingsmith = (command = "") => type(`npx -y ${NAME} ${command}`);
const server = async () =>
  serverFile.parse(JSON.parse(await readFile(join(home, "server.json"), "utf8")));

async function step(what: string, work: () => Promise<void>): Promise<void> {
  await work();
  console.log(`ok  ${what}`);
}

try {
  await mkdir(folder);
  await copyFile(tarball, join(folder, "findingsmith.tgz"));

  await step("it installs with nothing from the registry, and brings its licenses", async () => {
    await type("npm install --offline --no-audit --no-fund ./findingsmith.tgz");
    const modules = await readdir(join(folder, "node_modules"));
    assert.deepEqual(
      modules.filter((name) => !name.startsWith(".")),
      ["@0xexploitlabs"],
    );
    const files = await readdir(join(folder, "node_modules", NAME), { recursive: true });
    for (const name of ["LICENSE-MIT", "LICENSE-APACHE", "LICENSES", "README.md"]) {
      assert(files.includes(name), `${name} is missing`);
    }
    assert.equal(files.filter((name) => name.endsWith("licenses.md")).length, 2);
    assert.deepEqual(
      files.filter((name) => name.endsWith(".map")),
      [],
    );
  });

  await step("an agent writes a finding, and the page to read it is served", async () => {
    const client = new Client({ name: "package-test", version: "1.0.0" });
    await client.connect(
      new StdioClientTransport({
        command: "npx",
        args: ["-y", NAME, "mcp"],
        cwd: folder,
        env,
      }),
    );
    const call = async (name: string, args: Record<string, unknown>) => {
      const result = await client.callTool({ name, arguments: args });
      assert(!result.isError, JSON.stringify(result.content));
      return result.structuredContent;
    };
    const { project_id, address } = z
      .object({ project_id: z.string(), address: z.string() })
      .parse(await call("create_project", { name: "Shop test" }));
    const { id: finding_id } = z
      .object({ id: z.string() })
      .parse(await call("add_finding", { project_id, title: "Reflected XSS", rating: "High" }));
    const text = "The search field prints what it is sent.";
    await call("write_section", { project_id, finding_id, section: "Description", text });

    const findings = join(home, "projects", project_id, "findings");
    const [stored = ""] = await readdir(findings);
    assert((await readFile(join(findings, stored), "utf8")).includes(text));

    const page = await (await fetch(new URL("/", address))).text();
    assert(page.includes("data-local"), "the page is not marked as local");
    const script = /<script[^>]*\ssrc="([^"]+)"/.exec(page)?.[1];
    assert(script, "the page has no script");
    assert.equal((await fetch(new URL(script, address))).status, 200);
    await client.close();
  });

  await step("the server outlives the agent, and stops when it is told to", async () => {
    const { port } = await server();
    assert((await findingsmith()).includes(`http://127.0.0.1:${port}/`));
    assert((await findingsmith("stop")).includes("has stopped"));
    assert((await findingsmith("stop")).includes("was not running"));
  });

  await step("five started at once end up with one server", async () => {
    const said = await Promise.all(Array.from({ length: 5 }, () => findingsmith()));
    const { port } = await server();
    for (const text of said) assert(text.includes(`http://127.0.0.1:${port}/`), text);
  });

  await step("one that crashed is replaced", async () => {
    const { pid } = await server();
    process.kill(pid, "SIGKILL");
    await findingsmith();
    assert.notEqual((await server()).pid, pid);
  });
} finally {
  await findingsmith("stop").catch(console.error);
  await rm(root, { recursive: true, force: true, maxRetries: 10 });
}
