import { expect, type Page, test } from "@playwright/test";
import { blankFinding, newProject } from "./helpers";

function openLibrary(page: Page) {
  return page.keyboard.press("Control+Alt+l");
}

test("search forgives a slip, a tab lists one kind, and filters combine and clear", async ({
  page,
}) => {
  await newProject(page);
  await openLibrary(page);
  const dialog = page.getByRole("dialog");
  const options = dialog.getByRole("option");
  // The search field has the focus as the library opens.
  await page.keyboard.type("kerb");
  await expect(options.first()).toContainText("Kerberoastable service accounts");
  await page.getByLabel("Search the library").fill("deserialisaton");
  await expect(options.first()).toContainText("Insecure deserialisation");
  await page.getByLabel("Search the library").fill("");

  await dialog.getByRole("tab", { name: /Active Directory/ }).click();
  const count = await options.count();
  expect(count).toBeGreaterThan(5);
  for (const text of await options.allInnerTexts()) expect(text).toContain("Active Directory");

  await dialog.getByRole("button", { name: /Severity/ }).click();
  await page.getByRole("menuitemradio", { name: "High" }).click();
  await expect(dialog.getByText(/^\d+ of \d+$/)).toBeVisible();
  const high = await options.count();
  expect(high).toBeLessThan(count);
  for (const text of await options.allInnerTexts()) expect(text).toMatch(/\b[78]\.\d$/);

  await dialog.getByRole("button", { name: /Source/ }).click();
  await page.getByRole("menuitemradio", { name: "Mine" }).click();
  await expect(dialog.getByText("No entries of your own yet")).toBeVisible();
  await dialog.getByRole("button", { name: "Clear filters" }).click();
  await expect(options).toHaveCount(count);
});

test("three ticked entries become three findings in one action, by keyboard", async ({ page }) => {
  await newProject(page);
  await openLibrary(page);
  const dialog = page.getByRole("dialog");
  await page.keyboard.type("injection");
  await page.keyboard.press("Tab");
  // Tab leaves the search for the header; the list is reached by clicking or tabbing on.
  await dialog.getByRole("listbox").focus();
  for (const step of ["Space", "ArrowDown", "Space", "ArrowDown", "Space"]) {
    await page.keyboard.press(step);
  }
  await expect(dialog.getByText("3 selected")).toBeVisible();
  await expect(dialog.getByRole("option", { selected: true })).toHaveCount(3);
  await dialog.getByRole("button", { name: "Add 3 findings" }).click();
  await expect(dialog).toHaveCount(0);

  // The most severe opens first; all three are in the report with their IDs.
  const findings = page.locator("#project-nav").getByRole("link", { name: /^F-00\d/ });
  await expect(findings).toHaveCount(3);
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue(/injection/);

  // An entry already in the report is marked, and can still be added again with Enter.
  await openLibrary(page);
  await page.keyboard.type("SQL injection");
  await expect(dialog.getByRole("option").first()).toContainText("In report");
  await page.keyboard.press("Enter");
  await expect(findings).toHaveCount(4);
});

test("a finding saved to the library is offered in another project, without its assets or steps", async ({
  page,
}) => {
  await newProject(page);
  await blankFinding(page, "Debug console exposed");
  await page.getByLabel("Affected asset 1").fill("https://intranet.client.example/console");
  const editor = page.locator("article .cm-content").first();
  await editor.locator(".cm-line").first().click();
  await page.keyboard.press("End");
  await page.keyboard.type("\n\nThe framework's debug console is reachable.");
  await page.keyboard.press("Control+End");
  await page.keyboard.type("\n## Proof of concept\n\nBrowse to /console as alice@client.example.");
  await expect(editor).toContainText("alice@client.example");

  await page.getByRole("button", { name: "Finding actions" }).click();
  await page.getByRole("menuitem", { name: "Save to library" }).click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByText("Remove anything that names the client before saving."),
  ).toBeVisible();
  await expect(dialog.locator(".cm-content")).toContainText("debug console is reachable");
  await expect(dialog.locator(".cm-content")).not.toContainText("alice@client.example");
  await dialog.getByLabel("Tags").fill("debug, werkzeug");
  await dialog.getByRole("button", { name: "Save to library" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "Open library" }).click();
  await expect(dialog.getByRole("option")).toHaveText([/Debug console exposed.*Mine.*In report/s]);

  // Another project in the same browser has it under "Mine".
  await page.keyboard.press("Escape");
  await page.locator("#project-nav").getByRole("link", { name: "Projects" }).click();
  await newProject(page);
  await openLibrary(page);
  await page.keyboard.type("werkzeug");
  await expect(dialog.getByRole("option")).toHaveText([/Debug console exposed.*Mine/s]);
  await dialog.getByRole("button", { name: "Add finding" }).click();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Debug console exposed");
  await expect(page.getByLabel("Affected asset 1")).toHaveValue("");
  const body = page.locator("article .cm-content").first();
  await expect(body).toContainText("debug console is reachable");
  await expect(body).not.toContainText("alice@client.example");
});

test("an entry of your own can be edited, duplicated, deleted, exported and imported", async ({
  page,
}) => {
  await newProject(page);
  await openLibrary(page);
  const dialog = page.getByRole("dialog");
  // A built-in entry is read-only: it is duplicated to be edited.
  await page.keyboard.type("SQL injection");
  await dialog.getByRole("button", { name: "Duplicate to my library" }).click();
  await expect(dialog.getByRole("heading", { name: "Edit entry" })).toBeVisible();
  await dialog.getByLabel("Title").fill("SQL injection in reporting");
  await dialog.getByLabel("CVSS vector").fill("CVSS:3.1/AV:N");
  await expect(dialog.getByRole("button", { name: "Save entry" })).toBeDisabled();
  await dialog.getByLabel("CVSS vector").fill("CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:N/A:N");
  await dialog.getByRole("button", { name: "Save entry" }).click();
  const mine = dialog.getByRole("option").filter({ hasText: "Mine" });
  await expect(mine).toHaveText([/SQL injection in reporting.*6\.5/s]);

  await dialog.getByRole("button", { name: "Entry actions" }).click();
  await page.getByRole("menuitem", { name: "Duplicate" }).click();
  await dialog.getByRole("button", { name: "Save entry" }).click();
  await page.getByLabel("Search the library").fill("reporting");
  await expect(mine).toHaveCount(2);

  // With the source on "Mine", the header offers the file of your entries.
  await dialog.getByRole("button", { name: /Source/ }).click();
  await page.getByRole("menuitemradio", { name: "Mine" }).click();
  // The file holds both; deleting one and importing the file brings it back.
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Import or export" }).click();
  await page.getByRole("menuitem", { name: /Export/ }).click();
  const file = await (await download).path();

  await dialog.getByRole("option", { name: /\(copy\)/ }).click();
  await dialog.getByRole("button", { name: "Entry actions" }).click();
  await page.getByRole("menuitem", { name: "Delete entry" }).click();
  await expect(mine).toHaveCount(1);

  const chooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: "Import or export" }).click();
  await page.getByRole("menuitem", { name: /Import/ }).click();
  await (await chooser).setFiles(file);
  await expect(page.getByText("Imported 1 new")).toBeVisible();
  await expect(mine).toHaveCount(2);
});

test("a browser with projects from before the library store keeps them all", async ({ page }) => {
  // The database as version 1 left it, written before the app opens it.
  await page.addInitScript(() => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    const open = indexedDB.open("debrief", 1);
    open.onupgradeneeded = () => {
      const db = open.result;
      db.createObjectStore("projects", { keyPath: "id" });
      db.createObjectStore("findings", { keyPath: "id" }).createIndex("projectId", "projectId");
      db.createObjectStore("assets", { keyPath: "id" }).createIndex("projectId", "projectId");
      const now = new Date().toISOString();
      open.transaction?.objectStore("projects").put({
        id: "old-project",
        name: "Internal test 2025",
        createdAt: now,
        updatedAt: now,
      });
      open.transaction?.objectStore("findings").put({
        id: "old-finding",
        projectId: "old-project",
        title: "SMB signing not required",
        body: "## Description\n\nKept.",
        createdAt: now,
        updatedAt: now,
      });
    };
    open.onsuccess = () => open.result.close();
  });
  await page.goto("/#/projects");
  await page.getByRole("link", { name: "Internal test 2025", exact: true }).click();
  await expect(page.locator("#project-nav")).toContainText("SMB signing not required");
  // The new store is there too.
  await openLibrary(page);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Source/ })
    .click();
  await page.getByRole("menuitemradio", { name: "Mine" }).click();
  await expect(page.getByText("No entries of your own yet")).toBeVisible();
});
