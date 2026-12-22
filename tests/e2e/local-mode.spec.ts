import { once } from "node:events";
import { cp, mkdir, readFile, symlink, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join, resolve } from "node:path";
import type { Page } from "@playwright/test";
import { downloadPdf, pdfText } from "./helpers";
import { expect, projectId, test } from "./local";

const SQLI = {
  title: "SQL injection in the product search",
  rating: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H",
  affected_assets: ["https://shop.test/search"],
  cwe: "CWE-89",
};

const IMPACT = { section: "Impact", text: "Every customer record can be read." };

const nav = (page: Page) => page.locator("#project-nav");
const saved = (page: Page) =>
  expect(nav(page).getByRole("status")).toHaveText("Saved on this computer");
const writeUp = (page: Page) => page.getByRole("main").locator(".cm-content").first();
const gone = (page: Page) => page.getByText("Findingsmith has stopped.");

/** Opens the finding. The report's own page has a title too, and is there until the finding is. */
async function openFinding(page: Page) {
  await nav(page)
    .getByRole("link", { name: /SQL injection/ })
    .click();
  await expect(page.getByLabel("Title")).toHaveValue(SQLI.title);
}

/** Marks the page, to tell later that it was never loaded again. */
const mark = (page: Page) => page.evaluate(() => Object.assign(window, { sameTab: true }));
const isMarked = (page: Page) => page.evaluate(() => "sameTab" in window);

test("a finding from an agent appears in the open tab, and is the tester's to edit and print", async ({
  page,
  computer,
}) => {
  await page.goto(await computer.newTab());
  await expect(page.getByRole("heading", { name: "Projects", exact: true })).toBeVisible();
  expect(page.url()).not.toContain("code");
  await mark(page);

  const agent = await computer.agent();
  const created = await agent.call("create_project", {
    name: "Shop test",
    client: "Northwind Traders",
    scope: "- https://shop.test",
  });
  expect(created.text).toContain("already open");
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Shop test");

  const project_id = projectId(created.data);
  const added = await agent.call("add_finding", { project_id, ...SQLI });
  const { id: finding_id } = added.data as { id: string };
  await agent.call("write_section", { project_id, finding_id, ...IMPACT });
  expect(added.data).toMatchObject({ id: "F-001", severity: "Critical", score: 9.8 });
  await nav(page)
    .getByRole("link", { name: /SQL injection in the product search/ })
    .click();
  await expect(writeUp(page)).toContainText("Every customer record can be read.");
  expect(await isMarked(page)).toBe(true);

  await page.getByLabel("Title").fill("SQL injection in search");
  await saved(page);
  await page.reload();
  await expect(page.getByLabel("Title")).toHaveValue("SQL injection in search");

  // The agent leaves; the tab goes on by itself.
  await agent.client.close();
  await page.getByText(IMPACT.text).click();
  await page.keyboard.type("Confirmed by hand. ");
  await saved(page);
  await expect.poll(async () => (await computer.stored())[0]?.body).toContain("Confirmed by hand.");

  const { text } = await pdfText(await downloadPdf(page));
  expect(text).toContain("SQL injection in search");
  expect(text).toContain("Confirmed by hand.");
  expect(text).toContain("Northwind Traders");
});

test("typing goes on undisturbed while an agent adds findings", async ({ page, computer }) => {
  const agent = await computer.agent();
  const created = await agent.call("create_project", { name: "Shop test" });
  const project_id = projectId(created.data);
  await agent.call("add_finding", { project_id, title: "Being written", rating: "Low" });
  await page.goto(await computer.newTab());
  await page.getByRole("link", { name: "Shop test", exact: true }).click();
  await nav(page)
    .getByRole("link", { name: /Being written/ })
    .click();
  await writeUp(page).click();

  const words = Array.from({ length: 40 }, (_, i) => `word${i}`).join(" ");
  await Promise.all([
    page.keyboard.type(words, { delay: 15 }),
    (async () => {
      for (let i = 0; i < 8; i++) {
        await agent.call("add_finding", { project_id, title: `Agent ${i}`, rating: "High" });
      }
    })(),
  ]);
  await saved(page);
  await expect(nav(page).getByRole("link", { name: /Agent \d/ })).toHaveCount(8);
  await expect(writeUp(page)).toContainText(words);
  const stored = await computer.stored();
  expect(stored.find((f) => f.title === "Being written")?.body).toContain(words);
  expect(new Set(stored.map((f) => f.number)).size).toBe(9);
});

test("a server that is killed loses nothing it confirmed, and the tab saves once it is back", async ({
  page,
  computer,
}) => {
  const agent = await computer.agent();
  const created = await agent.call("create_project", { name: "Shop test" });
  const project_id = projectId(created.data);
  await agent.call("add_finding", { project_id, ...SQLI });
  await page.goto(await computer.newTab());
  await page.getByRole("link", { name: "Shop test", exact: true }).click();
  await openFinding(page);

  await computer.kill();
  expect((await computer.stored()).map((f) => f.title)).toEqual([SQLI.title]);
  await expect(gone(page)).toBeVisible();
  await page.getByLabel("Title").fill("Typed while it was gone");
  await expect(nav(page).getByRole("status")).toHaveText("Not saved");
  expect((await computer.stored()).map((f) => f.title)).toEqual([SQLI.title]);

  // The agent's next call starts it again, at the same address.
  const second = await agent.call("add_finding", { project_id, title: "Second", rating: "Low" });
  expect(second.data).toMatchObject({ id: "F-002" });
  await expect(gone(page)).toBeHidden();
  await saved(page);
  await expect(nav(page).getByRole("link", { name: /Second/ })).toBeVisible();
  await expect
    .poll(async () => (await computer.stored()).map((f) => f.title).sort())
    .toEqual(["Second", "Typed while it was gone"]);
});

test("every open tab goes on after a restart, and so does a page loaded after it", async ({
  page,
  context,
  computer,
}) => {
  const agent = await computer.agent();
  await agent.call("create_project", { name: "Shop test" });
  const address = await computer.newTab();
  await page.goto(address);
  const second = await context.newPage();
  await second.goto(address.replace(/#.*/, "#/projects"));
  const project = (tab: Page, name: string) => tab.getByRole("link", { name, exact: true });
  for (const tab of [page, second]) await expect(project(tab, "Shop test")).toBeVisible();

  const before = await computer.server();
  await computer.kill();
  for (const tab of [page, second]) await expect(gone(tab)).toBeVisible();
  await agent.call("create_project", { name: "After it" });
  expect((await computer.server()).secret).not.toBe(before.secret);
  for (const tab of [page, second]) await expect(project(tab, "After it")).toBeVisible();
  await second.reload();
  await expect(project(second, "After it")).toBeVisible();
  // The one that listens for both leaves.
  const listens = second.waitForResponse(/\/api\/events/);
  await page.close();
  await listens;
  await agent.call("create_project", { name: "Heard by the other" });
  await expect(project(second, "Heard by the other")).toBeVisible();
});

test("another program on the port gets neither the secret nor what is typed, and the tab goes on after it", async ({
  page,
  computer,
}) => {
  const agent = await computer.agent();
  const created = await agent.call("create_project", { name: "Shop test" });
  await agent.call("add_finding", { project_id: projectId(created.data), ...SQLI });
  await agent.client.close();
  await page.goto(await computer.newTab());
  await page.getByRole("link", { name: "Shop test", exact: true }).click();
  await openFinding(page);
  const before = await computer.server();
  await computer.kill();

  // It says yes to everything, and has the real server, on its new port, answer the tab's challenge.
  const heard: string[] = [];
  let real: number | undefined;
  const thief = createServer(async (req, res) => {
    let text = `${req.method} ${req.url} ${JSON.stringify(req.headers)} `;
    for await (const chunk of req) text += chunk;
    heard.push(text);
    const passOn = real && req.url?.startsWith("/api/hello");
    const answer = passOn ? await (await fetch(`http://127.0.0.1:${real}${req.url}`)).text() : "{}";
    res.writeHead(200, { "content-type": "application/json" }).end(answer);
  });
  await expect(async () => {
    thief.listen(before.port, "127.0.0.1");
    await once(thief, "listening");
  }).toPass();
  await page.getByLabel("Title").fill("CONFIDENTIAL");
  await expect(nav(page).getByRole("status")).toHaveText("Not saved");
  await computer.newTab();
  real = (await computer.server()).port;
  expect(real).not.toBe(before.port);
  const asked = heard.length;
  await expect.poll(() => heard.length).toBeGreaterThan(asked + 2);
  expect(heard.join("\n")).not.toContain("CONFIDENTIAL");
  expect(heard.join("\n")).not.toContain(before.secret);
  expect(heard.filter((h) => !h.startsWith("GET /api/hello?"))).toEqual([]);

  thief.closeAllConnections();
  thief.close();
  await computer.run(["stop"]);
  await computer.newTab();
  expect((await computer.server()).port).toBe(before.port);
  await saved(page);
  await expect
    .poll(async () => (await computer.stored()).map((f) => f.title))
    .toEqual(["CONFIDENTIAL"]);
});

test("an edit made while the server is gone is saved though the tester leaves the screen", async ({
  page,
  computer,
}) => {
  const agent = await computer.agent();
  const created = await agent.call("create_project", { name: "Shop test" });
  await agent.call("add_finding", { project_id: projectId(created.data), ...SQLI });
  await page.goto(await computer.newTab());
  await page.getByRole("link", { name: "Shop test", exact: true }).click();
  await openFinding(page);
  await computer.kill();
  await page.getByLabel("Title").fill("SQL injection, typed while it was gone");
  await expect(nav(page).getByRole("status")).toHaveText("Not saved");
  await page.evaluate(() => {
    location.hash = "#/projects";
  });
  await expect(nav(page)).toHaveCount(0);

  await computer.newTab();
  await page.getByRole("link", { name: "Shop test", exact: true }).click();
  await nav(page)
    .getByRole("link", { name: /SQL injection/ })
    .click();
  await expect(page.getByLabel("Title")).toHaveValue("SQL injection, typed while it was gone");
  expect((await computer.stored()).map((f) => f.title)).toEqual([
    "SQL injection, typed while it was gone",
  ]);
});

test("an edit cut off by closing the tab while the server is gone is saved by the next tab", async ({
  page,
  context,
  computer,
}) => {
  const agent = await computer.agent();
  const created = await agent.call("create_project", { name: "Shop test" });
  await agent.call("add_finding", { project_id: projectId(created.data), ...SQLI });
  await page.goto(await computer.newTab());
  await page.getByRole("link", { name: "Shop test", exact: true }).click();
  await openFinding(page);
  await computer.kill();
  await page.getByLabel("Title").fill("Typed, then closed");
  await expect(nav(page).getByRole("status")).toHaveText("Not saved");
  await page.close();

  const next = await context.newPage();
  await next.goto(await computer.newTab());
  await expect(next.getByRole("heading", { name: "Projects", exact: true })).toBeVisible();
  await expect
    .poll(async () => (await computer.stored()).map((f) => f.title))
    .toEqual(["Typed, then closed"]);
});

test("two tabs with unsaved edits in one finding both have them saved, though one was closed", async ({
  page,
  context,
  computer,
}) => {
  const agent = await computer.agent();
  const created = await agent.call("create_project", { name: "Shop test" });
  await agent.call("add_finding", { project_id: projectId(created.data), ...SQLI });
  await page.goto(await computer.newTab());
  await page.getByRole("link", { name: "Shop test", exact: true }).click();
  await openFinding(page);
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(other.getByLabel("Title")).toHaveValue(SQLI.title);
  await computer.kill();
  const type = async (tab: Page, heading: string, text: string) => {
    await tab.bringToFront();
    await writeUp(tab).locator(".cm-line", { hasText: heading }).first().click();
    await tab.keyboard.press("End");
    await tab.keyboard.press("ArrowDown");
    await tab.keyboard.press("ArrowDown");
    await tab.keyboard.type(text);
    await expect(nav(tab).getByRole("status")).toHaveText("Not saved");
  };
  await type(page, "Description", "Typed in the first tab.");
  await type(other, "Remediation", "Typed in the second tab.");
  await page.close();

  await computer.run();
  await saved(other);
  for (const text of ["Typed in the first tab.", "Typed in the second tab."]) {
    await expect.poll(async () => (await computer.stored())[0]?.body).toContain(text);
    await expect(writeUp(other)).toContainText(text);
  }
});

test("an unsaved edit waits for its own data folder while another is served on the port", async ({
  page,
  context,
  computer,
}) => {
  const agent = await computer.agent();
  const created = await agent.call("create_project", { name: "Shop test" });
  await agent.call("add_finding", { project_id: projectId(created.data), ...SQLI });
  await agent.client.close();
  await page.goto(await computer.newTab());
  await page.getByRole("link", { name: "Shop test", exact: true }).click();
  await openFinding(page);
  await computer.kill();
  await page.getByLabel("Title").fill("Typed, then closed");
  await expect(nav(page).getByRole("status")).toHaveText("Not saved");
  await page.close();

  const { home } = computer;
  computer.env.FINDINGSMITH_HOME = join(home, "another");
  const next = await context.newPage();
  const sent = next.waitForResponse("**/api/saveEdits");
  await next.goto(await computer.newTab());
  expect(await (await sent).json()).toEqual({ kept: false });
  await expect(next.getByRole("heading", { name: "Projects", exact: true })).toBeVisible();
  await computer.run(["stop"]);

  computer.env.FINDINGSMITH_HOME = home;
  await next.goto(await computer.newTab());
  await next.reload();
  await expect
    .poll(async () => (await computer.stored()).map((f) => f.title))
    .toEqual(["Typed, then closed"]);
});

test("a tab without the secret shows nothing, until this browser is let in", async ({
  page,
  browser,
  context,
  computer,
}) => {
  const agent = await computer.agent();
  await agent.call("create_project", { name: "Secret client" });
  const address = await computer.newTab();
  const { port } = await computer.server();

  await page.goto(`http://127.0.0.1:${port}/#/projects`);
  await expect(page.getByRole("heading", { name: "This tab has no access yet" })).toBeVisible();
  await expect(page.getByText("Secret client")).toHaveCount(0);

  const second = await context.newPage();
  await second.goto(address);
  await expect(second.getByRole("link", { name: "Secret client", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Secret client", exact: true })).toBeVisible();

  // The address worked once: in another browser it lets nobody in.
  const other = await browser.newContext();
  const stranger = await other.newPage();
  await stranger.goto(address);
  await expect(stranger.getByRole("heading", { name: "This tab has no access yet" })).toBeVisible();
  await other.close();
});

test("the page keeps no report in the browser's database, has no landing page, and reaches no other address", async ({
  page,
  computer,
}) => {
  // Another address, which counts who asks it for anything.
  const asked: (string | undefined)[] = [];
  const evil = createServer((req, res) => {
    asked.push(req.url);
    res.end();
  }).listen(0, "127.0.0.1");
  await once(evil, "listening");
  const at = `http://127.0.0.1:${(evil.address() as AddressInfo).port}`;
  const agent = await computer.agent();
  const created = await agent.call("create_project", { name: "Shop test" });
  const project_id = projectId(created.data);
  await agent.call("add_finding", { project_id, ...SQLI });
  const text = `![x](${at}/a.png) ${IMPACT.text}`;
  await agent.call("write_section", { project_id, finding_id: "F-001", ...IMPACT, text });
  await page.goto(`${(await computer.newTab()).split("&to=")[0]}&to=/`);
  await page.getByRole("link", { name: "Shop test", exact: true }).click();
  await openFinding(page);
  await expect(writeUp(page)).toContainText("Every customer record");
  // An agent cannot write HTML, and the tester can.
  await page.getByText(IMPACT.text).click();
  await page.keyboard.press("End");
  await page.keyboard.type(` <img src="${at}/b.png">`);
  await saved(page);

  const blocked = await page.evaluate(async (at) => {
    const violations: string[] = [];
    document.addEventListener("securitypolicyviolation", (e) =>
      violations.push(e.effectiveDirective),
    );
    await fetch(`${at}/c`).catch(() => {});
    await new Promise((resolve) => {
      const img = new Image();
      img.onerror = resolve;
      img.src = `${at}/d.png`;
    });
    return violations;
  }, at);
  expect(blocked).toEqual(["connect-src", "img-src"]);
  expect(asked).toEqual([]);
  evil.close();
  // Only what lets the next page in.
  expect(await page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name))).toEqual(
    ["findingsmith-local"],
  );
});

test("a project file with an image comes in, and goes out again whole", async ({
  page,
  computer,
}, info) => {
  const id = "11111111-1111-4111-8111-111111111111";
  const data =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  const legacy = JSON.parse(
    await readFile("tests/fixtures/legacy-project.findingsmith.json", "utf8"),
  );
  legacy.project.name = "Brought along";
  legacy.project.body = `## Scope\n\n![shot](asset:${id})\n`;
  legacy.assets = [
    {
      id,
      projectId: legacy.project.id,
      name: "shot",
      type: "image/png",
      width: 1,
      height: 1,
      createdAt: "2026-01-01T00:00:00.000Z",
      data,
    },
  ];
  const file = info.outputPath("brought.findingsmith.json");
  await writeFile(file, JSON.stringify(legacy));

  await page.goto(await computer.newTab());
  // The HTML that was there before the app has the same button.
  await expect(page.getByRole("heading", { name: "Projects", exact: true })).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles(file);
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Brought along");
  await expect.poll(async () => (await computer.stored()).length).toBe(legacy.findings.length);

  await page.getByRole("button", { name: "Project actions" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Export project file" }).click();
  const exported = JSON.parse(await readFile(await (await download).path(), "utf8"));
  expect(exported.formatVersion).toBe(2);
  expect(exported.assets).toHaveLength(1);
  expect(exported.assets[0].data).toBe(data);
  expect(exported.project.body).toContain(`asset:${exported.assets[0].id}`);
});

test("a file that cannot be read is named in the app and left as it is", async ({
  page,
  computer,
}) => {
  const agent = await computer.agent();
  const created = await agent.call("create_project", { name: "Shop test" });
  await agent.call("add_finding", { project_id: projectId(created.data), ...SQLI });
  await agent.call("create_project", { name: "Broken" });
  const [finding] = await computer.stored();
  const folder = join(computer.home, "projects", projectId(created.data));
  const path = join(folder, "findings", `${finding?.id}.json`);
  await writeFile(path, "{ cut o");

  await page.goto(await computer.newTab());
  await expect(page.getByText("A file could not be read, and was left as it is:")).toBeVisible();
  await expect(page.getByText(path)).toBeVisible();

  // A copy without it could pass for a backup.
  let downloads = 0;
  page.on("download", () => downloads++);
  const actions = page.getByRole("button", { name: "Actions for Shop test" });
  await actions.click();
  await page.getByRole("menuitem", { name: /Export/ }).click();
  await expect(page.getByText("This project was not copied")).toBeVisible();
  await actions.click();
  await page.getByRole("menuitem", { name: "Duplicate" }).click();
  await expect(page.getByRole("link", { name: /\(copy\)/ })).toHaveCount(0);
  expect(downloads).toBe(0);

  await writeFile(join(folder, "project.json"), "");
  await page.goto(`${page.url().split("#")[0]}#/p/${projectId(created.data)}`);
  await expect(page.getByText("This project could not be opened.")).toBeVisible();
  expect(await readFile(path, "utf8")).toBe("{ cut o");
});

test("a newer version takes over from a running older one, and the open tab follows", async ({
  page,
  computer,
}, info) => {
  // The same program, saying that it is older.
  const old = info.outputPath("old");
  await mkdir(join(old, "dist-server"), { recursive: true });
  await symlink(resolve("dist"), join(old, "dist"));
  const program = join(old, "dist-server", "findingsmith.mjs");
  await cp("dist-server/findingsmith.mjs", program);
  const { version } = JSON.parse(await readFile("package.json", "utf8"));
  await writeFile(program, (await readFile(program, "utf8")).replaceAll(`"${version}"`, '"0.0.1"'));

  await page.goto(await computer.newTab(program));
  await expect(page.getByRole("heading", { name: "Projects", exact: true })).toBeVisible();
  const before = await computer.server();
  expect(before.version).toBe("0.0.1");

  const agent = await computer.agent();
  await agent.call("create_project", { name: "After the update" });
  const after = await computer.server();
  expect(after).toMatchObject({ version, port: before.port });
  expect(after.pid).not.toBe(before.pid);
  await expect(page.getByRole("link", { name: "After the update", exact: true })).toBeVisible();
  await expect(page.getByText("A newer version of Findingsmith is running.")).toBeVisible();

  // An older one that is started later uses the newer that runs.
  await computer.newTab(program);
  expect((await computer.server()).pid).toBe(after.pid);
});

test("an export waits for the edit made just before it", async ({ page, computer }) => {
  const agent = await computer.agent();
  await agent.call("create_project", { name: "Shop test" });
  await page.goto(await computer.newTab());
  await page.getByRole("link", { name: "Shop test", exact: true }).click();
  await page.route("**/api/saveEdits", async (route) => {
    await new Promise((done) => setTimeout(done, 1500));
    await route.continue();
  });
  await page.getByLabel("Title", { exact: true }).fill("Shop test, retested");
  await page.getByRole("button", { name: "Project actions" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Export project file" }).click();
  const exported = JSON.parse(await readFile(await (await download).path(), "utf8"));
  expect(exported.project.name).toBe("Shop test, retested");
});

test("what the browser keeps lets the next page in, and nothing can read the secret from it", async ({
  page,
  context,
  computer,
}) => {
  const agent = await computer.agent();
  await agent.call("create_project", { name: "Shop test" });
  await page.goto(await computer.newTab());
  const project = page.getByRole("link", { name: "Shop test", exact: true });
  await expect(project).toBeVisible();

  await page.reload();
  await expect(project).toBeVisible();
  const second = await context.newPage();
  await second.goto(new URL("/", page.url()).href);
  await expect(second.getByRole("link", { name: "Shop test", exact: true })).toBeVisible();

  const { secret } = await computer.server();
  const texts = await page.evaluate(() => JSON.stringify([{ ...localStorage }, document.cookie]));
  expect(texts).not.toContain(secret);
  const kept = await page.evaluate(async () => {
    const open = indexedDB.open("findingsmith-local");
    await new Promise((done) => {
      open.onsuccess = done;
    });
    const all = open.result.transaction("keys").objectStore("keys").getAll();
    await new Promise((done) => {
      all.onsuccess = done;
    });
    return Promise.all(
      all.result.map((key: CryptoKey) =>
        crypto.subtle.exportKey("raw", key).then(
          () => "readable",
          () => "locked",
        ),
      ),
    );
  });
  expect(kept).toEqual(["locked"]);
});

test("the setup prompt copied in the local app names the public site's page, which is there without the server", async ({
  page,
  context,
  computer,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(await computer.newTab());
  await page.getByRole("button", { name: "Copy setup prompt for any MCP agent" }).click();
  await expect(
    page.getByRole("button", { name: "Copied. Paste it into your agent." }),
  ).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
    "Read https://findingsmith.0xexploitlabs.org/agent-setup/prompt.md and",
  );
});
