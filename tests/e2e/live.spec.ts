import type { Page } from "@playwright/test";
import { downloadPdf, pdfText } from "./helpers";
import { type Agent, expect, projectId, test } from "./local";

/** Long enough to be typed for the full two seconds, with a last word to look for. */
const long = (last: string) =>
  `${"The search box sends its text to the database. ".repeat(14)}${last}`;

const RATING = "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H";
const nav = (page: Page) => page.locator("#project-nav");
const title = (page: Page) => page.getByLabel("Title", { exact: true });
const writeUp = (page: Page) => page.getByRole("main").locator(".cm-content").first();
const bar = (page: Page) => page.getByRole("region", { name: "AI agent" });
const caret = (page: Page) => page.locator(".cm-agent-caret");
const follow = (page: Page) => bar(page).getByRole("button", { name: "Follow" });

async function report(agent: Agent, name = "Shop test"): Promise<string> {
  return projectId((await agent.call("create_project", { name })).data);
}

const add = (agent: Agent, project_id: string, name: string) =>
  agent.call("add_finding", {
    project_id,
    title: name,
    rating: RATING,
    affected_assets: ["https://shop.test/search"],
  });

const write = (
  agent: Agent,
  project_id: string,
  section: string,
  text: string,
  finding_id = "F-001",
) => agent.call("write_section", { project_id, finding_id, section, text });

/** Every sentence the page tells a screen reader of the agent, from now on. */
const listenToStatus = (page: Page) =>
  page.evaluate(() => {
    const said: string[] = [];
    Object.assign(window, { said });
    new MutationObserver(() => {
      const now = document.querySelector("[data-agent-bar] [role=status]")?.textContent;
      if (now && now !== said.at(-1)) said.push(now);
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  });
const statusSaid = (page: Page) =>
  page.evaluate(() => (window as unknown as { said: string[] }).said);

test("an untouched tab goes where the agent works, and shows each finding being written", async ({
  page,
  computer,
}) => {
  await page.goto(await computer.newTab());
  await expect(page.getByRole("heading", { name: "Projects", exact: true })).toBeVisible();
  await listenToStatus(page);
  const agent = await computer.agent();
  const project = await report(agent);
  await expect(title(page)).toHaveValue("Shop test");
  await expect(bar(page)).toContainText("Test Agent");

  for (const [id, name] of [
    ["F-001", "SQL injection in the search"],
    ["F-002", "Passwords in the log"],
  ] as const) {
    await add(agent, project, name);
    await expect(title(page)).toHaveValue(name, { timeout: 1000 });
    await expect(page.getByRole("button", { name: "Severity: Critical" })).toBeVisible();
    await expect(page.locator("main[data-agent-set]")).toBeVisible();

    await write(agent, project, "Description", long("Alpha."), id);
    // The text grows behind a caret with the agent's name, while the disk has all of it.
    await expect(caret(page)).toHaveText("Test Agent");
    await expect(writeUp(page)).toContainText("The search box");
    await expect(writeUp(page)).not.toContainText("Alpha.");
    await expect(bar(page)).toContainText(`Test Agent is writing Description in ${id}`);
    const stored = await computer.stored();
    expect(stored.find((f) => f.title === name)?.body).toContain("Alpha.");
    await write(agent, project, "Impact", "Every record can be read.", id);
    await expect(writeUp(page)).toContainText("Alpha.");
    await expect(writeUp(page)).toContainText("Every record can be read.");
    await expect(caret(page)).toHaveCount(0);
    await expect(bar(page)).toContainText("Test Agent is connected");
  }
  // One line for each step.
  expect(await statusSaid(page)).toEqual([
    "Test Agent has started the report",
    "Test Agent is adding F-001",
    "Test Agent is writing Description in F-001",
    "Test Agent is writing Impact in F-001",
    "Test Agent is adding F-002",
    "Test Agent is writing Description in F-002",
    "Test Agent is writing Impact in F-002",
  ]);
  // The focus was never taken, and Back leads to where the tab was before.
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe("BODY");
  await agent.client.close();
  await expect(bar(page)).toHaveCount(0);
});

test("the view keeps the line being written in sight", async ({ page, computer }) => {
  await page.setViewportSize({ width: 1200, height: 600 });
  await page.goto(await computer.newTab());
  const agent = await computer.agent();
  const project = await report(agent);
  await add(agent, project, "Long one");
  const paragraphs = Array.from({ length: 12 }, (_, i) => `Paragraph ${i} of the text.`);
  for (const section of ["Description", "Impact", "Remediation"]) {
    await write(agent, project, section, `${paragraphs.join("\n\n")}\n\nEnd of ${section}.`);
  }
  const end = page.getByText("End of Remediation.");
  await expect(end).toBeInViewport();
});

test("the tab stays where the tester clicks, until they follow again", async ({
  page,
  computer,
}) => {
  await page.goto(await computer.newTab());
  const agent = await computer.agent();
  const project = await report(agent);
  await add(agent, project, "First");
  await expect(title(page)).toHaveValue("First");
  await expect(follow(page)).toHaveCount(0);

  await title(page).click();
  await expect(follow(page)).toBeVisible();
  await add(agent, project, "Second");
  await write(agent, project, "Impact", "Second's impact.", "F-002");
  await expect(nav(page).getByRole("link", { name: /Second/ })).toBeVisible();
  await expect(bar(page)).toContainText("Test Agent is writing Impact in F-002");
  await expect(title(page)).toHaveValue("First");
  await expect(title(page)).toBeFocused();
  // Not even a reload makes it move.
  await page.reload();
  await expect(bar(page)).toContainText("Test Agent is connected");
  await add(agent, project, "Third");
  await expect(nav(page).getByRole("link", { name: /Third/ })).toBeVisible();
  await expect(title(page)).toHaveValue("First");

  await follow(page).click();
  await expect(title(page)).toHaveValue("Third");
  await expect(follow(page)).toHaveCount(0);
  await add(agent, project, "Fourth");
  await expect(title(page)).toHaveValue("Fourth");

  for (const act of [
    () => page.mouse.wheel(0, 50),
    () => page.keyboard.press("ArrowDown"),
    () => page.goBack(),
  ]) {
    await act();
    await expect(follow(page)).toBeVisible();
    await follow(page).click();
    await expect(follow(page)).toHaveCount(0);
  }
});

test("a tester's edit during the typing shows the rest at once, and both are kept", async ({
  page,
  computer,
}) => {
  await page.goto(await computer.newTab());
  const agent = await computer.agent();
  const project = await report(agent);
  await add(agent, project, "Edited");
  await expect(title(page)).toHaveValue("Edited");
  await write(agent, project, "Impact", long("Omega."));
  await expect(caret(page)).toBeVisible();
  await writeUp(page).locator(".cm-line").first().click();
  await expect(caret(page)).toBeVisible();
  await page.keyboard.press("End");
  await page.keyboard.type("!");
  expect(await writeUp(page).textContent()).toContain("Omega.");
  await expect(caret(page)).toHaveCount(0);
  await expect
    .poll(async () => (await computer.stored())[0]?.body)
    .toMatch(/^## Description!\n[\s\S]*Omega\./);
});

test("a reload during the typing shows the whole text", async ({ page, computer }) => {
  await page.goto(await computer.newTab());
  const agent = await computer.agent();
  const project = await report(agent);
  await add(agent, project, "Reloaded");
  await expect(title(page)).toHaveValue("Reloaded");
  await write(agent, project, "Impact", long("Omega."));
  await expect(caret(page)).toBeVisible();
  await page.reload();
  await expect(writeUp(page)).toContainText("Omega.");
  await expect(caret(page)).toHaveCount(0);
});

test("a PDF made during the typing has the whole text", async ({ page, computer }) => {
  await page.goto(await computer.newTab());
  const agent = await computer.agent();
  const project = await report(agent);
  await add(agent, project, "Printed");
  await expect(title(page)).toHaveValue("Printed");
  await write(agent, project, "Description", long("Alpha."));
  await write(agent, project, "Impact", long("Omega."));
  await expect(caret(page)).toBeVisible();
  const { text } = await pdfText(await downloadPdf(page));
  expect(text).toContain("Alpha.");
  expect(text).toContain("Omega.");
});

test("with reduced motion the text is there at once, and the tab still follows", async ({
  page,
  computer,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(await computer.newTab());
  const agent = await computer.agent();
  const project = await report(agent);
  await add(agent, project, "At once");
  await expect(title(page)).toHaveValue("At once");
  await page.evaluate(() => {
    new MutationObserver(() => {
      if (document.querySelector(".cm-agent-caret")) Object.assign(window, { typed: true });
    }).observe(document.body, { childList: true, subtree: true });
  });
  await write(agent, project, "Impact", long("Omega."));
  await expect(writeUp(page)).toContainText("Omega.", { timeout: 1000 });
  await expect(bar(page)).toContainText("Test Agent is writing Impact in F-001");
  expect(await page.evaluate(() => "typed" in window)).toBe(false);
});

test("two agents at once each have their say, and the tab stays with the first", async ({
  page,
  computer,
}) => {
  await page.goto(await computer.newTab());
  const one = await computer.agent();
  const two = await computer.agent();
  const project = await report(one);
  await add(one, project, "From one");
  await expect(title(page)).toHaveValue("From one");
  await add(two, project, "From two");
  await expect(bar(page)).toHaveText(/^Test Agent .* · Test Agent is adding F-002/);
  // The other one's finding: it is told first which that is.
  expect((await write(two, project, "Impact", "x", "F-001")).text).toContain('"From one"');
  await Promise.all([
    write(one, project, "Description", long("Alpha."), "F-001"),
    write(two, project, "Impact", long("Omega."), "F-001"),
    write(two, project, "Impact", "Two's impact.", "F-002"),
  ]);
  await expect(caret(page)).toHaveCount(2);
  await expect(title(page)).toHaveValue("From one");
  await expect(writeUp(page)).toContainText("Alpha.");
  await expect(writeUp(page)).toContainText("Omega.");
  const bodies = Object.fromEntries((await computer.stored()).map((f) => [f.title, f.body]));
  expect(bodies["From two"]).toContain("Two's impact.");

  await one.client.close();
  await expect(bar(page)).not.toContainText("·");
  await write(two, project, "Description", "Two goes on.", "F-002");
  await expect(title(page)).toHaveValue("From two");
});

test("an agent does not write over text it does not know of", async ({ page, computer }) => {
  const agent = await computer.agent();
  const project = await report(agent);
  await add(agent, project, "Shared");
  const first = await write(agent, project, "Impact", "The agent's.");
  expect(first.text).toContain("Still empty: Description, Steps to reproduce");
  await page.goto(await computer.newTab());
  await page.getByRole("link", { name: "Shop test", exact: true }).click();
  await nav(page)
    .getByRole("link", { name: /Shared/ })
    .click();
  await page.getByText("The agent's.").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" And the tester's.");
  await expect.poll(async () => (await computer.stored())[0]?.body).toContain("And the tester's.");

  const refused = await write(agent, project, "Impact", "Again.");
  expect(refused.isError).toBe(true);
  expect(refused.text).toContain("The agent's. And the tester's.");
  const revision = /revision ([0-9a-f]+)/.exec(refused.text)?.[1];
  const taken = { project_id: project, finding_id: "F-001", section: "Impact", text: "Agreed." };
  expect((await agent.call("write_section", { ...taken, revision })).isError).toBe(false);
  await expect(writeUp(page)).toContainText("Agreed.");
});

test("the project list says which project an agent works in", async ({ page, computer }) => {
  const agent = await computer.agent();
  await report(agent, "Quiet one");
  await report(agent, "Shop test");
  await page.goto(await computer.newTab());
  const row = (name: string) => page.getByRole("row").filter({ hasText: name });
  await expect(row("Shop test")).toContainText("Works here: Test Agent");
  await expect(row("Quiet one")).not.toContainText("Test Agent");
  await expect(page.getByText("One project per report, stored on this computer.")).toBeVisible();
  await agent.client.close();
  await expect(row("Shop test")).not.toContainText("Test Agent");
});
