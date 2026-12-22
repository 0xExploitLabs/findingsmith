import { execFile } from "node:child_process";
import { once } from "node:events";
import { readFile, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { join } from "node:path";
import { promisify } from "node:util";
import { expect, projectId, standInBrowser, start, test } from "./local";

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

test("programs started at the same moment end up with one server", async ({ computer }) => {
  const ports = await Promise.all(
    Array.from({ length: 5 }, async () => new URL(await computer.newTab()).port),
  );
  expect(new Set(ports).size).toBe(1);
  const { pid } = await computer.server();
  await computer.newTab();
  expect((await computer.server()).pid).toBe(pid);
});

test("what a crash left behind is replaced on the same port, and its secret opens nothing more", async ({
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
  expect(after.port).toBe(before.port);
  expect(after.pid).not.toBe(process.pid);
  const { status } = await fetch(`http://127.0.0.1:${after.port}/api/listProjects`, {
    method: "POST",
    headers: { authorization: `Bearer ${before.secret}`, "content-type": "application/json" },
    body: "{}",
  });
  expect(status).toBe(401);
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

test("an agent never writes in another finding than the one it was given", async ({
  page,
  computer,
}) => {
  const agent = await computer.agent();
  const { data } = await agent.call("create_project", { name: "Shop test" });
  const project_id = projectId(data);
  await agent.call("add_finding", { project_id, title: "Verbose banner", rating: "Low" });
  await agent.call("add_finding", { project_id, title: "SQL injection", rating: "Critical" });
  const write = (finding_id: string, text: string, by = agent) =>
    by.call("write_section", { project_id, finding_id, section: "Description", text });
  const bodyOf = async (title: string) =>
    (await computer.stored()).find((f) => f.title === title)?.body ?? "";

  await page.goto(await computer.newTab());
  await page.getByRole("link", { name: "Shop test", exact: true }).click();
  await page.getByRole("button", { name: "Project actions" }).click();
  await page.getByRole("menuitem", { name: /Renumber/ }).click();
  await page
    .getByRole("alertdialog")
    .or(page.getByRole("dialog"))
    .getByRole("button", { name: /Renumber/ })
    .click();
  await expect
    .poll(async () => (await computer.stored()).find((f) => f.title === "SQL injection")?.number)
    .toBe(1);

  const refused = await write("F-002", "The search parameter is injectable.");
  expect(refused.isError).toBe(true);
  expect(refused.text).toContain('is F-001 "SQL injection" now');
  expect(refused.text).toContain('F-002 "Verbose banner"');
  expect(await bodyOf("Verbose banner")).not.toContain("injectable");
  // It has learned both IDs at once.
  expect((await write("F-002", "The server names its version.")).isError).toBe(false);
  expect((await write("F-001", "The search parameter is injectable.")).isError).toBe(false);
  expect(await bodyOf("Verbose banner")).toContain("names its version");
  expect(await bodyOf("SQL injection")).toContain("injectable");

  // Sent together after they changed again: both were written with the old ones in mind.
  await agent.call("add_finding", { project_id, title: "Open redirect", rating: "Medium" });
  await page.getByRole("button", { name: "Project actions" }).click();
  await page.getByRole("menuitem", { name: /Renumber/ }).click();
  await page
    .getByRole("alertdialog")
    .or(page.getByRole("dialog"))
    .getByRole("button", { name: /Renumber/ })
    .click();
  await expect
    .poll(async () => (await computer.stored()).find((f) => f.title === "Open redirect")?.number)
    .toBe(2);
  const impact = (finding_id: string, text: string) =>
    agent.call("write_section", { project_id, finding_id, section: "Impact", text });
  const [redirect, banner] = await Promise.all([
    impact("F-003", "Users can be sent to another site."),
    impact("F-002", "The version is shown."),
  ]);
  expect(redirect.text).toContain('is F-002 "Open redirect" now');
  expect(banner.text).toContain('is F-003 "Verbose banner" now');
  expect([redirect.isError, banner.isError]).toEqual([true, true]);
  expect(await bodyOf("Open redirect")).not.toContain("The version is shown.");

  // One that was given nothing in this session first hears which finding it is.
  const other = await computer.agent();
  const section = { project_id, finding_id: "F-001", section: "Impact", text: "Bad." };
  const asked = await other.call("write_section", section);
  expect(asked.isError).toBe(true);
  expect(asked.text).toContain('It is F-001 "SQL injection"');
  expect((await other.call("write_section", section)).isError).toBe(false);
});

test("the first report opens one tab, and the next ones none while it is there", async ({
  page,
  computer,
}) => {
  test.skip(process.platform !== "linux", "the stand-in for the browser is Linux's opener");
  const browser = await standInBrowser(computer);
  const agent = await computer.agent(browser.env);
  const first = await agent.call("create_project", { name: "First" });
  expect(first.text).toContain("opened in the user's browser");
  // It has not come up yet, and is not opened twice.
  await agent.call("create_project", { name: "Second" });
  const opened = await browser.opened();
  expect(opened).toHaveLength(1);

  // Every user of the computer can read the arguments of a program, and none but the owner this file.
  const path = opened[0] ?? "";
  expect(path).not.toContain("code=");
  expect((await stat(path)).mode & 0o777).toBe(0o600);

  await page.goto(`file://${path}`);
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("First");
  expect((await agent.call("create_project", { name: "Third" })).text).toContain("already open");
  expect(await browser.opened()).toHaveLength(1);
});

test("a server that does not answer gets no second one beside it", async ({ computer }) => {
  test.skip(process.platform === "win32", "Windows cannot pause a process");
  await computer.newTab();
  const { pid } = await computer.server();
  process.kill(pid, "SIGSTOP");
  try {
    await expect(computer.run()).rejects.toThrow(`process ID ${pid}`);
    await expect(computer.run(["stop"])).rejects.toThrow(`process ID ${pid}`);
  } finally {
    process.kill(pid, "SIGCONT");
  }
  await computer.newTab();
  expect((await computer.server()).pid).toBe(pid);
});

test("a server that another has replaced writes nothing more, and the agent goes on with the other", async ({
  computer,
}) => {
  const agent = await computer.agent();
  const { data } = await agent.call("create_project", { name: "Shop test" });
  const before = await computer.server();
  await writeFile(
    join(computer.home, "server.json"),
    JSON.stringify({ ...before, pid: process.pid }),
  );
  const added = await agent.call("add_finding", {
    project_id: projectId(data),
    title: "Written once",
    rating: "Low",
  });
  expect(added.isError, added.text).toBe(false);
  expect((await computer.stored()).map((f) => f.title)).toEqual(["Written once"]);
  expect((await computer.server()).pid).not.toBe(before.pid);
  await expect.poll(() => isRunning(before.pid)).toBe(false);
});

test("an agent is there for the tabs again after the server was restarted", async ({
  computer,
}) => {
  const agent = await computer.agent();
  const { data } = await agent.call("create_project", { name: "Shop test" });
  await computer.kill();
  await computer.newTab();
  await agent.call("add_finding", { project_id: projectId(data), title: "New", rating: "Low" });
  const { port, secret } = await computer.server();
  const answer = await fetch(`http://127.0.0.1:${port}/api/listAgents`, {
    method: "POST",
    headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" },
    body: "{}",
  });
  expect(await answer.json()).toMatchObject({ agents: [{ name: "Test Agent" }] });
});

test("on a full disk the program says why it does not start, and starts once there is room", async ({
  computer,
}, info) => {
  // A disk of 64 KB, in a mount namespace of its own. Not every system lets a user make one.
  const inside = (script: string) =>
    promisify(execFile)("unshare", ["-rm", "sh", "-c", script], { env: computer.env });
  const possible = await inside(`mount -t tmpfs -o size=64k tmpfs "${computer.home}"`).then(
    () => true,
    () => false,
  );
  test.skip(!possible, "needs a disk of its own");
  const said = info.outputPath("said.txt");
  const run = `"${process.execPath}" dist-server/findingsmith.mjs`;
  await inside(`
    mount -t tmpfs -o size=64k tmpfs "${computer.home}"
    head -c 1000000 /dev/zero > "${computer.home}/fill" 2> /dev/null
    ${run} > "${said}" 2>&1
    rm "${computer.home}/fill"
    timeout 10 ${run} >> "${said}" 2>&1
    ${run} stop >> "${said}" 2>&1`);
  const text = await readFile(said, "utf8");
  expect(text).toContain("no space left on device");
  expect(text).toContain("Open this address");
});
