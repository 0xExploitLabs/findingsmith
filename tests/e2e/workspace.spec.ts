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
  await page.getByRole("button", { name: "Open project menu" }).click();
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

  // The open finding is marked, and a severity chip filters the list until clicked again.
  await expect(list.getByRole("link", { name: /Verbose errors/ })).toHaveAttribute(
    "aria-current",
    "page",
  );
  const critical = page.getByRole("button", { name: "Critical: 1" });
  await critical.click();
  await expect(list.getByRole("link")).toHaveCount(1);
  await critical.click();
  await expect(list.getByRole("link")).toHaveCount(2);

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
  await expect(nav.getByRole("status")).toHaveText("Saved");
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
  // Each count's label is whole, on a phone and at a tablet width where the sidebar takes room.
  const tiles = page.getByRole("list", { name: "Findings by severity" }).locator("li span");
  for (const width of [320, 800]) {
    await page.setViewportSize({ width, height: 700 });
    await expect(tiles.last()).toHaveText("Info");
    const cut = await tiles.evaluateAll((spans) =>
      spans.filter((s) => s.textContent && s.scrollWidth > s.clientWidth).map((s) => s.textContent),
    );
    expect(cut, `at ${width} pixels`).toEqual([]);
  }
});

test("the overview lists each finding by its ID, with its first affected asset and its status", async ({
  page,
}) => {
  await newProject(page);
  await blankFinding(page, "Open redirect");
  await page.getByLabel("Affected asset 1").fill("https://app.example.com/login");
  await page.getByLabel("Affected asset 1").press("Enter");
  await page.getByLabel("Affected asset 2").fill("https://app.example.com/logout");
  await page.getByRole("button", { name: "Status: Open" }).click();
  await page.getByRole("menuitemradio", { name: "Not retested", exact: true }).click();
  await page.locator("#project-nav").getByRole("link", { name: "Overview" }).click();

  const row = page.getByRole("row", { name: /Open redirect/ });
  await expect(row.getByRole("cell").first()).toHaveText("F-001");
  await expect(row).toContainText("https://app.example.com/login +1");
  await expect(row).toContainText("Not retested");
  await row.getByRole("link", { name: "Open redirect" }).click();
  await expect(page.getByLabel("Title")).toHaveValue("Open redirect");
});
