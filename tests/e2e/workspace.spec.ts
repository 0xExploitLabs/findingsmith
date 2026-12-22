import { expect, type Page, test } from "@playwright/test";
import { blankFinding, newProject } from "./helpers";

async function addFromLibrary(page: Page, query: string) {
  await page.keyboard.press("Control+Alt+l");
  await page.getByLabel("Search the library").fill(query);
  await page.getByRole("dialog").getByRole("option").first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Add finding" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

test("on a phone the project menu is a drawer, and the library still adds a finding", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await newProject(page);
  const nav = page.locator("#project-nav");
  await expect(nav).toBeHidden();
  const opener = page.getByRole("button", { name: "Open project menu" });
  await opener.click();
  await expect(nav).toBeVisible();
  // The drawer takes the keyboard with it, the page behind it takes none, and Escape hands it back.
  await expect(nav.getByRole("button", { name: "Close project menu" })).toBeFocused();
  await expect(page.getByRole("main")).toHaveAttribute("inert", "");
  await page.keyboard.press("Escape");
  await expect(nav).toBeHidden();
  await expect(opener).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(nav).toBeVisible();

  // One pane at a time: the list, then the template with its way in.
  await nav.getByRole("button", { name: "From the library" }).click();
  await page.getByLabel("Search the library").fill("IDOR");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "Add finding" })).toBeHidden();
  await dialog.getByRole("option").first().click();
  await dialog.getByRole("button", { name: "Add finding" }).click();

  await expect(page.getByLabel("Title", { exact: true })).toHaveValue(
    "Insecure direct object reference",
  );
  await expect(nav).toBeHidden();
  // The document has the screen to itself: its title is not squeezed by a sidebar.
  const title = await page.getByLabel("Title", { exact: true }).boundingBox();
  expect(title?.width).toBeGreaterThan(300);
});

test("the sidebar folds to a rail of icons and stays that way", async ({ page }) => {
  await newProject(page);
  await addFromLibrary(page, "IDOR");
  const nav = page.locator("#project-nav");
  expect((await nav.boundingBox())?.width).toBe(256);

  await page.getByRole("button", { name: "Fold sidebar" }).click();
  const unfold = page.getByRole("button", { name: "Unfold sidebar" });
  await expect(unfold).toBeVisible();
  expect((await nav.boundingBox())?.width).toBe(48);
  // Focus follows to the button that undoes it, and the open finding's icon carries the accent bar.
  await expect(unfold).toBeFocused();
  const bar = await nav
    .getByRole("button", { name: "Findings" })
    .evaluate((b) => getComputedStyle(b, "::before").width);
  expect(bar).toBe("2px");
  // Every icon names itself in a tooltip.
  await nav.getByRole("link", { name: "Report details" }).hover();
  const tooltip = page.locator("[role=tooltip]");
  await expect(tooltip).toHaveText("Report details");
  // The findings are a popover away, and the report one click.
  await nav.getByRole("button", { name: "Findings" }).click();
  await expect(
    page.getByRole("menuitem", { name: "F-001 Insecure direct object reference" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await nav.getByRole("link", { name: "Report details" }).click();
  await expect(page).toHaveURL(/\/details$/);

  // The choice outlives a reload, and Ctrl+\ opens it again.
  await page.reload();
  await expect(unfold).toBeVisible();
  await page.keyboard.press("Control+\\");
  await expect(page.getByRole("button", { name: "Fold sidebar" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Overview" })).toBeVisible();
});

test("a finding row shows its ID, severity, status and what it still needs", async ({ page }) => {
  await newProject(page);
  await addFromLibrary(page, "SQL injection");
  await page.getByRole("button", { name: "Status: Open" }).click();
  await page.getByRole("menuitemradio", { name: "Fixed", exact: true }).click();
  await blankFinding(page, "Verbose errors");
  const list = page.locator("#project-nav").getByRole("list", { name: "Findings" });
  // Each row says all of it to a screen reader, too.
  const rows = list.getByRole("link");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toHaveAccessibleName(
    /^F-001 SQL injection ?, Critical, Fixed, needs affected assets$/,
  );
  await expect(rows.nth(1)).toHaveAccessibleName(
    /^F-002 Verbose errors ?, Medium, needs a write-up, remediation, affected assets and a CVSS score$/,
  );
  await expect(rows.nth(0)).toContainText("F-001");
  // The marker says what is missing when the pointer is on it.
  const needs = list.getByRole("link").nth(1).locator("[aria-hidden=true]").last();
  await needs.hover();
  await expect(page.locator("[role=tooltip]")).toHaveText(
    "Needs a write-up, remediation, affected assets and a CVSS score",
  );

  // The open finding is marked.
  await expect(list.getByRole("link", { name: /Verbose errors/ })).toHaveAttribute(
    "aria-current",
    "page",
  );

  // Alt+Down and Alt+Up step through the findings, as the arrows in the top bar do.
  await page.keyboard.press("Alt+ArrowUp");
  await expect(page.getByLabel("Title")).toHaveValue("SQL injection");
  await page.getByRole("button", { name: "Next finding" }).click();
  await expect(page.getByLabel("Title")).toHaveValue("Verbose errors");
});

test("with 200 findings only the lists scroll", async ({ page }) => {
  await newProject(page);
  await addFromLibrary(page, "IDOR");
  // Copies of one finding, written straight to the store, then loaded as the app loads a project.
  await page.evaluate(async () => {
    const projectId = location.hash.split("/")[2];
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open("debrief");
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    const store = db.transaction("findings").objectStore("findings");
    const all = await new Promise<{ projectId: string }[]>((resolve) => {
      const r = store.getAll();
      r.onsuccess = () => resolve(r.result);
    });
    const first = all.find((f) => f.projectId === projectId);
    const write = db.transaction("findings", "readwrite").objectStore("findings");
    for (let i = 0; i < 199; i++) {
      write.put({ ...first, id: `copy-${i}`, title: `Copy ${i}`, order: i + 1 });
    }
    await new Promise((resolve) => {
      write.transaction.oncomplete = resolve;
    });
    location.hash = `#/p/${projectId}`;
  });
  await page.reload();
  const nav = page.locator("#project-nav");
  const list = nav.getByRole("list", { name: "Findings" });
  await expect(list.getByRole("link")).toHaveCount(200);
  const library = nav.getByRole("button", { name: "Library" });
  const before = await library.boundingBox();
  await list.hover();
  await page.mouse.wheel(0, 4000);
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(1000);
  // The header, the report group and the bottom links stay where they are.
  expect(await library.boundingBox()).toEqual(before);
  await expect(nav.getByRole("link", { name: "Report details" })).toBeInViewport();

  // The overview's table is as long as the findings, and its header stays on top.
  const table = page.getByRole("main").getByRole("table");
  await expect(table.getByRole("row")).toHaveCount(201);
  await page.getByRole("main").getByRole("cell", { name: "Copy 100" }).scrollIntoViewIfNeeded();
  await expect(table.getByRole("columnheader", { name: "Title" })).toBeInViewport();
  await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toBeInViewport();
});

test("a failed save says so, and Retry writes it", async ({ page }) => {
  await newProject(page);
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    (window as unknown as { restorePut: () => void }).restorePut = () => {
      IDBObjectStore.prototype.put = put;
    };
    IDBObjectStore.prototype.put = () => {
      throw new DOMException("The disk is full", "QuotaExceededError");
    };
  });
  await page.getByLabel("Title", { exact: true }).fill("Renamed project");
  const nav = page.locator("#project-nav");
  await expect(nav.getByRole("status")).toHaveText("Not saved");
  await page.evaluate(() => (window as unknown as { restorePut: () => void }).restorePut());
  await nav.getByRole("button", { name: "Retry" }).click();
  await expect(nav.getByRole("status")).toHaveText("Saved in this browser");
  await page.reload();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Renamed project");
});

test("a menu opens where it stays, so a quick click lands on its entry", async ({ page }) => {
  await newProject(page);
  const add = page.locator("#project-nav").getByRole("button", { name: "Add finding" });
  await add.click();
  const menu = page.getByRole("menu");
  /** Where the menu is drawn at a given point of its opening animation. */
  const at = (progress: "start" | "end") =>
    menu.evaluate((panel, progress) => {
      for (const animation of panel.getAnimations()) {
        animation.pause();
        animation.currentTime = progress === "start" ? 0 : 10_000;
      }
      const { left, right, top } = panel.getBoundingClientRect();
      return { left, right, top };
    }, progress);
  const start = await at("start");
  const end = await at("end");
  // The opening grows a little from the trigger's corner, not a slide across the page.
  expect(Math.abs(start.left - end.left)).toBeLessThan(6);
  expect(Math.abs(start.top - end.top)).toBeLessThan(8);
  // Aligned to the end of its button, inside the window.
  const button = await add.boundingBox();
  expect(Math.abs(end.right - ((button?.x ?? 0) + (button?.width ?? 0)))).toBeLessThan(2);
  expect(end.left).toBeGreaterThanOrEqual(0);
});

test("on a phone and beside the sidebar, severity labels and toasts fit", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).first().click();
  await page.getByLabel("Project name").fill("Narrow screens");
  await page.getByRole("button", { name: "Create project" }).click();
  await page.getByRole("button", { name: "Add from the library" }).first().click();
  // A phone shows the list first, and the entry once one is picked.
  await page.getByRole("option").first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Add finding" }).click();
  // The toast spans the phone instead of half of it, so its line does not wrap.
  const toast = page.locator("[aria-live] > div").first();
  await expect(toast).toContainText("Added");
  expect((await toast.boundingBox())?.height).toBeLessThan(48);
  await page.evaluate(() => {
    location.hash = location.hash.replace(/\/f\/.*$/, "");
  });
  // The severity's name is whole, on a phone and at a tablet width where the sidebar takes room.
  const names = page.getByRole("list", { name: "Findings by severity" }).locator("li span");
  for (const width of [320, 800]) {
    await page.setViewportSize({ width, height: 700 });
    await expect(names.first()).toBeVisible();
    const cut = await names.evaluateAll((spans) =>
      spans.filter((s) => s.textContent && s.scrollWidth > s.clientWidth).map((s) => s.textContent),
    );
    expect(cut, `at ${width} pixels`).toEqual([]);
    // Nothing on the overview is wider than the screen.
    const wide = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(wide, `at ${width} pixels`).toBe(false);
  }
  // Nor taller: the page scrolls inside itself, never the window under it.
  await page.setViewportSize({ width: 320, height: 420 });
  await expect(names.first()).toBeVisible();
  const tall = await page.evaluate(
    () => document.documentElement.scrollHeight > document.documentElement.clientHeight,
  );
  expect(tall).toBe(false);
  // With no room for a column, what the finding needs is under its title, in words.
  await expect(page.getByRole("main").getByRole("row", { name: /SQL injection/ })).toContainText(
    "Needs affected assets",
  );
  // The title is refitted to the narrow screen: none of its lines are cut off.
  await page.setViewportSize({ width: 1024, height: 700 });
  const title = page.getByLabel("Title", { exact: true });
  await title.fill("A project name long enough to take three lines of a phone held upright");
  await page.setViewportSize({ width: 320, height: 700 });
  await expect
    .poll(() => title.evaluate((t) => t.scrollHeight - t.clientHeight))
    .toBeLessThanOrEqual(0);
});

test("the overview lists each finding by its ID, with its first affected asset and its status", async ({
  page,
}) => {
  // Wide enough for every column: the affected asset is the first to go when there is less room.
  await page.setViewportSize({ width: 1680, height: 900 });
  await newProject(page);
  await blankFinding(page, "Open redirect");
  await page.getByLabel("Affected asset 1").fill("https://app.example.com/login");
  await page.getByLabel("Affected asset 1").press("Enter");
  await page.getByLabel("Affected asset 2").fill("https://app.example.com/logout");
  await page.getByRole("button", { name: "Status: Open" }).click();
  await page.getByRole("menuitemradio", { name: "Not retested", exact: true }).click();
  await page.locator("#project-nav").getByRole("link", { name: "Overview" }).click();

  const row = page.getByRole("row", { name: /Open redirect/ });
  // After the box that selects it, the row starts with its ID.
  await expect(row.getByRole("cell").nth(1)).toHaveText("F-001");
  await expect(row).toContainText("https://app.example.com/login +1");
  await expect(row).toContainText("Not retested");
  await row.getByRole("link", { name: "Open redirect" }).click();
  await expect(page.getByLabel("Title")).toHaveValue("Open redirect");
});

test("the overview starts on the top bar's line, and what is left sits where the other screens have their rail", async ({
  page,
}) => {
  await newProject(page);
  await addFromLibrary(page, "IDOR");
  await page.locator("#project-nav").getByRole("link", { name: "Overview" }).click();
  const left = async (name: string, locator: import("@playwright/test").Locator) => {
    const box = await locator.boundingBox();
    expect(box, name).not.toBeNull();
    return Math.round(box?.x ?? 0);
  };
  // The breadcrumb's words, the title, the table's first column: one left edge.
  await expect(page.getByRole("main").getByRole("heading", { name: /^Findings/ })).toBeVisible();
  const crumb = page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link");
  const edge = (await left("breadcrumb", crumb)) + 4;
  expect(await left("title", page.getByLabel("Title", { exact: true }))).toBe(edge);
  expect(
    await left("findings", page.getByRole("main").getByRole("heading", { name: /^Findings/ })),
  ).toBe(edge);
  // The table's first column is the box that selects a row: it stands on that edge too.
  const box = page.getByRole("main").getByRole("checkbox", { name: "Select F-001" });
  expect(await left("first box", box)).toBe(edge);

  // "Before sending" is a column at the right edge, as wide as the editor's rail.
  const column = await page.getByRole("complementary", { name: /^Before sending/ }).boundingBox();
  expect(column?.width).toBe(304);
  expect((column?.x ?? 0) + (column?.width ?? 0)).toBe(1440);
  await page
    .getByRole("link", { name: /Insecure direct object reference/ })
    .first()
    .click();
  // The editor's rail slides in: once it has settled, it stands on the same line.
  const rail = page.getByRole("complementary", { name: "Finding details" });
  await expect.poll(async () => (await rail.boundingBox())?.x).toBe(column?.x);
});

test("a finding that lacks something says what, and a complete one carries no mark", async ({
  page,
}) => {
  await newProject(page);
  await addFromLibrary(page, "SQL injection");
  await page.getByLabel("Affected asset 1").fill("https://app.example.com/login");
  await blankFinding(page, "Verbose errors");
  await page.locator("#project-nav").getByRole("link", { name: "Overview" }).click();

  const table = page.getByRole("main").getByRole("table");
  const done = table.getByRole("row", { name: /SQL injection/ });
  const open = table.getByRole("row", { name: /Verbose errors/ });
  await expect(open).toContainText("a write-up, remediation, affected assets and a CVSS score");
  // No tick, no "ready": a finished finding is a plain row, here and in the sidebar.
  await expect(done.getByRole("img")).toHaveCount(0);
  await expect(done.getByRole("cell").last()).toHaveText("");
  await expect(page.getByRole("img", { name: /ready/i })).toHaveCount(0);
  await expect(page.getByText(/ready/i)).toHaveCount(0);
  // Every finding is Open, so there is no column that says so sixty times.
  await expect(table.getByRole("columnheader", { name: "Status" })).toHaveCount(0);
});

test("the overview's counts filter its findings, and what is left narrows them to the unfinished", async ({
  page,
}) => {
  await newProject(page);
  await addFromLibrary(page, "SQL injection");
  await page.getByLabel("Affected asset 1").fill("https://app.example.com/login");
  await blankFinding(page, "Verbose errors");
  await blankFinding(page, "Open redirect");
  await page.locator("#project-nav").getByRole("link", { name: "Overview" }).click();
  // The sidebar lists the findings and leaves the counting to the overview.
  await expect(page.locator("#project-nav").getByRole("button", { name: /Critical/ })).toHaveCount(
    0,
  );

  const rows = page.getByRole("main").getByRole("table").locator("tbody tr");
  await expect(rows).toHaveCount(3);
  const critical = page.getByRole("button", { name: "Critical 1" });
  await critical.click();
  await expect(critical).toHaveAttribute("aria-pressed", "true");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("SQL injection");
  await expect(page.getByRole("main").getByRole("heading", { name: /^Findings/ })).toHaveText(
    "Findings 1 of 3",
  );
  await critical.click();
  await expect(rows).toHaveCount(3);

  // The report's own gaps are lines to follow; the unfinished findings are one line.
  const left = page.getByRole("complementary", { name: /^Before sending/ });
  await expect(left.getByRole("link", { name: "Prepared by is not set" })).toBeVisible();
  await left.getByRole("button", { name: "2 findings are incomplete" }).click();
  await expect(rows).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Incomplete 2" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await left.getByRole("link", { name: "Prepared by is not set" }).click();
  await expect(page.getByLabel("Prepared by", { exact: true })).toBeFocused();
});

test("the report's outline is one list under Report details, and long outlines leave the findings room", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 640 });
  await newProject(page);
  await addFromLibrary(page, "IDOR");
  const nav = page.locator("#project-nav");
  const sections = nav.getByRole("list", { name: "Report sections" });
  await expect(sections.getByRole("link")).toHaveText([
    "Executive summary",
    "Scope",
    "Methodology",
  ]);
  // Each section starts under the words "Report details", joined to its icon by a rule.
  const details = await nav
    .getByRole("link", { name: "Report details" })
    .locator("span")
    .boundingBox();
  const first = sections.getByRole("link").first();
  expect((await first.locator("span").boundingBox())?.x).toBe(details?.x);
  expect(await first.evaluate((a) => getComputedStyle(a, "::before").width)).toBe("1px");

  // Twelve more sections: the outline scrolls in its own space, and the findings keep theirs.
  await nav.getByRole("link", { name: "Report details" }).click();
  await page.locator("article .cm-content").click();
  await page.keyboard.press("Control+End");
  for (let i = 1; i <= 12; i++) await page.keyboard.type(`\n## Appendix ${i}\n\nText.\n`);
  await expect(sections.getByRole("link")).toHaveCount(15);
  await expect(nav.getByRole("link", { name: /F-001/ })).toBeInViewport();
  await expect(nav.getByRole("button", { name: "Library" })).toBeInViewport();
  expect(await sections.evaluate((ul) => ul.scrollHeight > ul.clientHeight)).toBe(true);
  // What gives way is the outline's length, never a row's height.
  for (const name of ["Overview", "Report details", "Appendix 1"]) {
    expect((await nav.getByRole("link", { name, exact: true }).boundingBox())?.height).toBe(28);
  }
  expect((await sections.boundingBox())?.height).toBeGreaterThanOrEqual(84);
});

test("Rename in the project's menu puts the cursor in its title", async ({ page }) => {
  await newProject(page);
  await page.getByRole("button", { name: "Project actions" }).click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  await expect(page.getByLabel("Title", { exact: true })).toBeFocused();
  await page.keyboard.type("Renamed from the menu");
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Renamed from the menu");
  // One finding is "1 finding" where the project is about to be deleted.
  await blankFinding(page, "Open redirect");
  await page.locator("#project-nav").getByRole("link", { name: "Overview" }).click();
  await page.getByRole("button", { name: "Project actions" }).click();
  await page.getByRole("menuitem", { name: "Delete project" }).click();
  await expect(page.getByRole("dialog")).toContainText("its 1 finding and all screenshots");
});

test("in manual order a finding moves with the keyboard, and keeps the focus", async ({ page }) => {
  await newProject(page);
  await blankFinding(page, "First");
  await blankFinding(page, "Second");
  await blankFinding(page, "Third");
  const nav = page.locator("#project-nav");
  await nav.getByRole("button", { name: "Sort findings" }).click();
  await page.getByRole("menuitemradio", { name: /Manual order/ }).click();
  const rows = nav.getByRole("list", { name: "Findings" }).getByRole("link");
  const order = async () => (await rows.allTextContents()).map((t) => t.split(",")[0]);
  expect(await order()).toEqual(["F-001First", "F-002Second", "F-003Third"]);
  await rows.first().focus();
  await page.keyboard.press("Alt+ArrowDown");
  await expect.poll(order).toEqual(["F-002Second", "F-001First", "F-003Third"]);
  await expect(rows.nth(1)).toBeFocused();
  await page.keyboard.press("Alt+ArrowDown");
  await page.keyboard.press("Alt+ArrowDown");
  await expect.poll(order).toEqual(["F-002Second", "F-003Third", "F-001First"]);
  await page.keyboard.press("Alt+ArrowUp");
  await expect.poll(order).toEqual(["F-002Second", "F-001First", "F-003Third"]);
  await expect(rows.nth(1)).toBeFocused();
});

test("the new project dialog says what is optional beside the label, and its fields keep their names and their distance", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).first().click();
  const dialog = page.getByRole("dialog");
  const name = dialog.getByLabel("Project name", { exact: true });
  const client = dialog.getByLabel("Client", { exact: true });
  // The word sits beside the label and describes the field: its name stays "Client".
  await expect(dialog.getByText("optional", { exact: true })).toBeVisible();
  await expect(client).toHaveAccessibleDescription("optional");
  await expect(name).toHaveAccessibleDescription("");
  // The second field's label keeps clear of the first field.
  const above = await name.boundingBox();
  const label = await dialog.getByText("Client", { exact: true }).boundingBox();
  expect((label?.y ?? 0) - ((above?.y ?? 0) + (above?.height ?? 0))).toBeGreaterThanOrEqual(12);
  // Left empty, it is no obstacle.
  await name.fill("Optional client");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Optional client");
});

/** A project with five findings, F-001 to F-005, on its overview. */
async function fiveFindings(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await newProject(page);
  for (const title of ["One", "Two", "Three", "Four", "Five"]) await blankFinding(page, title);
  await page.locator("#project-nav").getByRole("link", { name: "Overview" }).click();
  await expect(page.getByRole("main").locator("tbody tr")).toHaveCount(5);
}

const listed = (page: Page) =>
  page
    .getByRole("main")
    .locator("tbody tr")
    .evaluateAll((rows) => rows.map((row) => row.textContent?.match(/F-\d+/)?.[0]));

test("several findings are ticked in the overview and deleted in one action, and one undo brings them back with their IDs", async ({
  page,
}) => {
  await fiveFindings(page);
  const main = page.getByRole("main");
  const bar = page.getByRole("group", { name: "Selected findings" });
  await expect(bar).toHaveCount(0);

  // One tick, then shift on another: every row between them goes with it.
  await main.getByRole("checkbox", { name: "Select F-002" }).click();
  await expect(bar.getByRole("status")).toHaveText("1 finding selected");
  await main.getByRole("checkbox", { name: "Select F-004" }).click({ modifiers: ["Shift"] });
  await expect(bar.getByRole("status")).toHaveText("3 findings selected");
  for (const id of ["F-002", "F-003", "F-004"]) {
    await expect(main.getByRole("checkbox", { name: `Select ${id}` })).toBeChecked();
  }
  await expect(main.getByRole("checkbox", { name: "Select F-001" })).not.toBeChecked();
  // A tick is not a click on the row: the overview is still the page.
  await expect(page).toHaveURL(/overview|\/p\/[^/]+$/);

  // The delete names what goes, and asks once.
  await bar.getByRole("button", { name: "Delete" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Delete 3 findings?");
  await expect(dialog).toContainText("F-002, F-003 and F-004 will be removed from the project.");
  await dialog.getByRole("button", { name: "Delete 3 findings" }).click();

  // The others keep their IDs, in the table and in the sidebar, and nothing stays ticked.
  await expect.poll(() => listed(page)).toEqual(["F-001", "F-005"]);
  await expect(page.locator('#project-nav a[href*="/f/"]')).toHaveCount(2);
  await expect(bar).toHaveCount(0);
  await expect(main.getByRole("checkbox", { checked: true })).toHaveCount(0);

  // One undo puts all three back, each in its place and under its own ID.
  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => listed(page)).toEqual(["F-001", "F-002", "F-003", "F-004", "F-005"]);
  await expect(main.getByRole("link", { name: "Three" })).toBeVisible();
  await expect(main.getByRole("checkbox", { checked: true })).toHaveCount(0);
  // And they are stored again: a reload still has them.
  await page.reload();
  await expect(main.locator("tbody tr")).toHaveCount(5);
  await expect.poll(() => listed(page)).toEqual(["F-001", "F-002", "F-003", "F-004", "F-005"]);
});

test("the selection works from the keyboard: Space ticks, the box in the header takes all, Escape lets go", async ({
  page,
}) => {
  await fiveFindings(page);
  const main = page.getByRole("main");
  const bar = page.getByRole("group", { name: "Selected findings" });
  const all = main.getByRole("checkbox", { name: "Select all findings" });

  await main.getByRole("checkbox", { name: "Select F-003" }).focus();
  await page.keyboard.press("Space");
  await expect(bar.getByRole("status")).toHaveText("1 finding selected");
  // Some, not all: the header's box says so.
  expect(await all.evaluate((box: HTMLInputElement) => box.indeterminate)).toBe(true);

  await all.focus();
  await page.keyboard.press("Space");
  await expect(bar.getByRole("status")).toHaveText("5 findings selected");
  await expect(all).toBeChecked();

  // The bar's controls are reached with Tab after the table, and Escape clears the selection.
  await expect(bar.getByRole("button", { name: "Delete" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(bar).toHaveCount(0);
  await expect(main.getByRole("checkbox", { checked: true })).toHaveCount(0);
  await expect(main.locator("tbody tr")).toHaveCount(5);
});

test("a single finding deleted from its own page can be brought back the same way", async ({
  page,
}) => {
  await fiveFindings(page);
  await page.getByRole("main").getByRole("link", { name: "Two" }).click();
  await page.getByRole("button", { name: "Finding actions" }).click();
  await page.getByRole("menuitem", { name: "Delete finding" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete finding" }).click();
  await expect.poll(() => listed(page)).toEqual(["F-001", "F-003", "F-004", "F-005"]);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => listed(page)).toEqual(["F-001", "F-002", "F-003", "F-004", "F-005"]);
});
