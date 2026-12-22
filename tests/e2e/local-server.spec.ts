import { once } from "node:events";
import { chmod, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { join } from "node:path";
import { expect, projectId, start, test } from "./local";

test("programs started at the same moment end up with one server", async ({ computer }) => {
  const ports = await Promise.all(
    Array.from({ length: 5 }, async () => new URL(await computer.newTab()).port),
  );
  expect(new Set(ports).size).toBe(1);
  const { pid } = await computer.server();
  await computer.newTab();
  expect((await computer.server()).pid).toBe(pid);
});

test("what a crash left behind is replaced, and its secret and port are kept", async ({
  computer,
}) => {
  await computer.newTab();
  const before = await computer.server();
  await computer.kill();
  // Also when another program has been given the process ID since.
  const file = join(computer.home, "server.json");
  await writeFile(file, JSON.stringify({ ...before, pid: process.pid }));
  await writeFile(join(computer.home, "server.lock"), "999999999 left");
  await computer.newTab();
  const after = await computer.server();
  expect(after).toMatchObject({ port: before.port, secret: before.secret });
  expect(after.pid).not.toBe(process.pid);
});

test("another program on the port is not taken for the server, and does not get the secret", async ({
  computer,
}) => {
  await computer.newTab();
  const { port, secret } = await computer.server();
  await computer.kill();
  let heard = "";
  const impostor = createServer((socket) => {
    socket.on("data", (data) => {
      heard += data;
      socket.end('HTTP/1.1 200 OK\r\nconnection: close\r\n\r\n{"version":"9.9.9","proof":"x"}');
    });
    socket.on("error", () => {});
  });
  await expect(async () => {
    impostor.listen(port, "127.0.0.1");
    await once(impostor, "listening");
  }).toPass();
  await computer.newTab();
  expect((await computer.server()).port).not.toBe(port);
  expect(heard).toContain("/api/hello");
  expect(heard).not.toContain(secret);
  impostor.close();
});

test("the file with the secret is its owner's only", async ({ computer }) => {
  test.skip(process.platform === "win32", "Windows has no such modes");
  await computer.newTab();
  expect((await stat(join(computer.home, "server.json"))).mode & 0o777).toBe(0o600);
});

test("stop ends the server, and says so when there is none", async ({ computer }) => {
  await computer.newTab();
  const { pid } = await computer.server();
  expect(await computer.run(["stop"])).toContain("has stopped");
  expect(() => process.kill(pid, 0)).toThrow();
  expect(await computer.run(["stop"])).toContain("was not running");
});

test("an agent's process ends with the agent, and the server stays", async ({ computer }) => {
  const agent = await computer.agent();
  await agent.call("create_project", { name: "Shop test" });
  const { pid } = await computer.server();
  await agent.client.close();
  expect(() => process.kill(pid, 0)).not.toThrow();

  // One that leaves before it has said anything ends too.
  const silent = start(computer, ["mcp"]);
  const [code] = await once(silent, "exit");
  expect(code).toBe(0);
});

test("two agents that write at the same time get IDs of their own", async ({ computer }) => {
  const [a, b] = await Promise.all([computer.agent(), computer.agent()]);
  const created = await a.call("create_project", { name: "Shared" });
  const project_id = projectId(created.data);
  const answers = await Promise.all(
    Array.from({ length: 10 }, (_, i) =>
      (i % 2 ? a : b).call("add_finding", { project_id, title: `Finding ${i}`, rating: "Low" }),
    ),
  );
  expect(new Set(answers.map((x) => (x.data as { id: string }).id)).size).toBe(10);
  expect(await computer.stored()).toHaveLength(10);
});

test("a tool says what is wrong in words an agent can act on", async ({ computer }) => {
  const agent = await computer.agent();
  const { tools } = await agent.client.listTools();
  expect(tools.map((t) => t.name).sort()).toEqual([
    "add_finding",
    "create_project",
    "write_section",
  ]);

  const { data } = await agent.call("create_project", { name: "Shop test" });
  const project_id = projectId(data);
  const add = async (args: object) => {
    const { text, isError } = await agent.call("add_finding", { project_id, title: "x", ...args });
    return isError ? text : `accepted: ${text}`;
  };
  expect(await add({ rating: "CVSS:3.1/AV:N/AC:L" })).toContain("Missing PR, UI, S, C, I, A.");
  expect(await add({})).toContain("rating");
  expect(await add({ rating: "Low", cwe: "SQLi" })).toContain("such as CWE-89");
  for (const id of ["../../etc", "11111111-1111-4111-8111-111111111111"]) {
    expect(await add({ rating: "Low", project_id: id })).toContain("There is no report");
  }
  expect(await computer.stored()).toEqual([]);
});

test("the first report opens one tab, and the next ones none while it is there", async ({
  page,
  computer,
}) => {
  test.skip(process.platform !== "linux", "the stand-in for the browser is Linux's opener");
  const bin = join(computer.home, "bin");
  const opened = join(computer.home, "opened.txt");
  await mkdir(bin);
  await writeFile(join(bin, "xdg-open"), `#!/bin/sh\necho "$1" >> "${opened}"\n`);
  await chmod(join(bin, "xdg-open"), 0o755);
  const agent = await computer.agent({
    PATH: `${bin}:${process.env.PATH}`,
    DISPLAY: ":0",
    FINDINGSMITH_NO_OPEN: "",
  });
  const first = await agent.call("create_project", { name: "First" });
  expect(first.text).toContain("opened in the user's browser");
  // It has not come up yet, and is not opened twice.
  await agent.call("create_project", { name: "Second" });
  const addresses = (await readFile(opened, "utf8")).trim().split("\n");
  expect(addresses).toHaveLength(1);

  await page.goto(addresses[0] ?? "");
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("First");
  expect((await agent.call("create_project", { name: "Third" })).text).toContain("already open");
  expect((await readFile(opened, "utf8")).trim().split("\n")).toHaveLength(1);
});
