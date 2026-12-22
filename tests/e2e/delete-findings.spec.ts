import { expect, type Page, test } from "@playwright/test";
import { blankFinding, newProject, storedTitles } from "./helpers";

/** A project with five findings, F-001 to F-005, on its overview. */
async function fiveFindings(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await newProject(page);
  for (const title of ["One", "Two", "Three", "Four", "Five"]) await blankFinding(page, title);
  await overview(page);
  await expect(page.getByRole("main").locator("tbody tr")).toHaveCount(5);
}

const overview = (page: Page) =>
  page.locator("#project-nav").getByRole("link", { name: "Overview" }).click();

const ids = (texts: string[]) => texts.map((text) => text.match(/F-\d+/)?.[0]);

/** The IDs in the overview's table, top to bottom: most severe first, then by ID. */
const inTable = async (page: Page) =>
  ids(await page.getByRole("main").locator("tbody tr").allTextContents());

/** The IDs in the sidebar, top to bottom. */
const inSidebar = async (page: Page) =>
  ids(
    await page
      .locator("#project-nav")
      .getByRole("list", { name: "Findings" })
      .getByRole("link")
      .allTextContents(),
  );

/** The sidebar lists by severity until it is told otherwise, and forgets on a reload. */
async function sortManually(page: Page) {
  await page.locator("#project-nav").getByRole("button", { name: "Sort findings" }).click();
  await page.getByRole("menuitemradio", { name: /Manual order/ }).click();
}

/** The findings of the open project as IndexedDB holds them, in the order it reads them. */
const stored = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<{ number: number; order: number; title: string }[]>((resolve, reject) => {
        const projectId = location.hash.split("/")[2];
        const open = indexedDB.open("debrief");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const all = open.result.transaction("findings").objectStore("findings").getAll();
          all.onerror = () => reject(all.error);
          all.onsuccess = () =>
            resolve(
              all.result
                .filter((f) => f.projectId === projectId)
                .map(({ number, order, title }) => ({ number, order, title })),
            );
        };
      }),
  );

const saved = (page: Page) =>
  expect(page.locator("#project-nav").getByRole("status")).toHaveText("Saved in this browser");

const box = (page: Page, id: string) =>
  page.getByRole("main").getByRole("checkbox", { name: `Select ${id}` });

const bar = (page: Page) => page.getByRole("group", { name: "Selected findings" });

/** Ticks the findings in the overview and deletes them, through the question. */
async function deleteTicked(page: Page, ...refs: string[]) {
  for (const ref of refs) await box(page, ref).click();
  await bar(page).getByRole("button", { name: "Delete" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^Delete (finding|\d+ findings)$/ })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

const undo = (page: Page) => page.getByRole("button", { name: "Undo" });

test("several findings are ticked in the overview and deleted in one action, and a reload does not bring them back", async ({
  page,
}) => {
  await fiveFindings(page);
  const main = page.getByRole("main");
  await expect(bar(page)).toHaveCount(0);

  // One tick, then shift on another: every row between them goes with it.
  await box(page, "F-002").click();
  await expect(bar(page).getByRole("status")).toHaveText("1 finding selected");
  await box(page, "F-004").click({ modifiers: ["Shift"] });
  await expect(bar(page).getByRole("status")).toHaveText("3 findings selected");
  for (const id of ["F-002", "F-003", "F-004"]) await expect(box(page, id)).toBeChecked();
  await expect(box(page, "F-001")).not.toBeChecked();
  // A tick is not a click on the row: the overview is still the page.
  await expect(main.locator("tbody tr")).toHaveCount(5);

  // The delete names what goes, and asks once.
  await bar(page).getByRole("button", { name: "Delete" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Delete 3 findings?");
  await expect(dialog).toContainText("F-002, F-003 and F-004 will be removed from the project.");
  await dialog.getByRole("button", { name: "Delete 3 findings" }).click();

  // The others keep their IDs, in the table and in the sidebar, and nothing stays ticked.
  await expect.poll(() => inTable(page)).toEqual(["F-001", "F-005"]);
  await expect.poll(() => inSidebar(page)).toEqual(["F-001", "F-005"]);
  await expect(bar(page)).toHaveCount(0);
  await expect(main.getByRole("checkbox", { checked: true })).toHaveCount(0);

  // They are gone from the browser's storage, not only from the screen.
  await saved(page);
  await page.reload();
  await expect(main.locator("tbody tr")).toHaveCount(2);
  expect(await inTable(page)).toEqual(["F-001", "F-005"]);
  expect((await stored(page)).map((f) => f.title).sort()).toEqual(["Five", "One"]);
});

test("one Undo brings every deleted finding back as it was: its place, its ID, its write-up, its score and its picture", async ({
  page,
}) => {
  await fiveFindings(page);
  const main = page.getByRole("main");

  // A finding with something to lose: a score, a sentence and a screenshot.
  await main.getByRole("link", { name: "Three" }).click();
  await page.getByLabel("CVSS vector or score").fill("7.5");
  const editor = page.locator("article .cm-content");
  await editor.locator(".cm-line").nth(2).click();
  await page.keyboard.type("Reproduced on the login form.");
  await editor.evaluate(async (content) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 8;
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!png) throw new Error("No picture to paste");
    const data = new DataTransfer();
    data.items.add(new File([png], "login.png", { type: "image/png" }));
    content.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }),
    );
  });
  const picture = editor.locator(".cm-lp-image img");
  await expect(picture).toHaveCount(1);

  // An order of the writer's own: the last finding first.
  await sortManually(page);
  await page
    .locator("#project-nav")
    .getByRole("list", { name: "Findings" })
    .getByRole("link", { name: /Five/ })
    .focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press("Alt+ArrowUp");
  const order = ["F-005", "F-001", "F-002", "F-003", "F-004"];
  await expect.poll(() => inSidebar(page)).toEqual(order);

  await overview(page);
  await deleteTicked(page, "F-002", "F-003", "F-004");
  await expect.poll(() => inSidebar(page)).toEqual(["F-005", "F-001"]);

  const asItWas = async () => {
    await expect.poll(() => inSidebar(page)).toEqual(order);
    const row = main.getByRole("row", { name: /Three/ });
    await expect(row).toContainText("F-003");
    await expect(row).toContainText("High");
    await expect(row).toContainText("7.5");
    await row.getByRole("link", { name: "Three" }).click();
    await expect(editor).toContainText("Reproduced on the login form.");
    await expect(picture).toHaveCount(1);
    await expect
      .poll(() => picture.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
      .toBe(8);
  };
  await undo(page).click();
  await asItWas();
  await expect(main.getByRole("checkbox", { checked: true })).toHaveCount(0);

  // And it is all stored again: a reload shows the same.
  await saved(page);
  await overview(page);
  await page.reload();
  await expect(main.locator("tbody tr")).toHaveCount(5);
  await sortManually(page);
  await asItWas();
});

test("the selection works from the keyboard: Space ticks, the box in the header takes all, Escape lets go", async ({
  page,
}) => {
  await fiveFindings(page);
  const main = page.getByRole("main");
  const all = main.getByRole("checkbox", { name: "Select all findings" });

  await box(page, "F-003").focus();
  await page.keyboard.press("Space");
  await expect(bar(page).getByRole("status")).toHaveText("1 finding selected");
  // Some, not all: the header's box says so.
  expect(await all.evaluate((el: HTMLInputElement) => el.indeterminate)).toBe(true);

  await all.focus();
  await page.keyboard.press("Space");
  await expect(bar(page).getByRole("status")).toHaveText("5 findings selected");
  await expect(all).toBeChecked();

  // The bar's controls are reached with Tab after the table, and Escape clears the selection.
  await expect(bar(page).getByRole("button", { name: "Delete" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(bar(page)).toHaveCount(0);
  await expect(main.getByRole("checkbox", { checked: true })).toHaveCount(0);
  await expect(main.locator("tbody tr")).toHaveCount(5);
});

test("a single finding deleted from its own page can be brought back the same way, and stays after a reload", async ({
  page,
}) => {
  await fiveFindings(page);
  await page.getByRole("main").getByRole("link", { name: "Two" }).click();
  await page.getByRole("button", { name: "Finding actions" }).click();
  await page.getByRole("menuitem", { name: "Delete finding" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete finding" }).click();
  await expect.poll(() => inTable(page)).toEqual(["F-001", "F-003", "F-004", "F-005"]);
  await undo(page).click();
  const all = ["F-001", "F-002", "F-003", "F-004", "F-005"];
  await expect.poll(() => inTable(page)).toEqual(all);
  await saved(page);
  await page.reload();
  await expect(page.getByRole("main").locator("tbody tr")).toHaveCount(5);
  expect(await inTable(page)).toEqual(all);
});

test("the Undo goes when its project is left or deleted: it never acts on a project that is not open", async ({
  page,
}) => {
  await fiveFindings(page);
  await deleteTicked(page, "F-005");
  await expect(undo(page)).toBeVisible();

  // Left: the offer is gone, and the project opens again as it was left.
  await page.locator("#project-nav").getByRole("link", { name: "Projects" }).click();
  await expect(page.getByRole("heading", { name: "Projects", exact: true })).toBeVisible();
  await expect(undo(page)).toHaveCount(0);
  await page.getByRole("link", { name: /External web application test/ }).click();
  await expect(page.getByRole("main").locator("tbody tr")).toHaveCount(4);

  // Deleted: nothing is left to bring a finding back into.
  await deleteTicked(page, "F-004");
  await expect(undo(page)).toBeVisible();
  await page.getByRole("button", { name: "Project actions" }).click();
  await page.getByRole("menuitem", { name: "Delete project" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete project" }).click();
  await expect(page.getByRole("heading", { name: "Projects", exact: true })).toBeVisible();
  await expect(undo(page)).toHaveCount(0);
  // The project stays deleted, and none of its findings is left behind in storage.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Projects", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /External web application test/ })).toHaveCount(0);
  expect(await storedTitles(page)).toEqual([]);
});

test("an Undo that cannot be written says so, and Retry writes it", async ({ page }) => {
  await fiveFindings(page);
  await deleteTicked(page, "F-002", "F-003");
  await saved(page);
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    (window as unknown as { restorePut: () => void }).restorePut = () => {
      IDBObjectStore.prototype.put = put;
    };
    IDBObjectStore.prototype.put = () => {
      throw new DOMException("The disk is full", "QuotaExceededError");
    };
  });
  await undo(page).click();

  // The findings are back on the page, and the page says they are not stored yet.
  const all = ["F-001", "F-002", "F-003", "F-004", "F-005"];
  await expect.poll(() => inTable(page)).toEqual(all);
  const nav = page.locator("#project-nav");
  await expect(nav.getByRole("status")).toHaveText("Not saved");
  await expect(page.getByText(/Could not save/)).toBeVisible();

  await page.evaluate(() => (window as unknown as { restorePut: () => void }).restorePut());
  await nav.getByRole("button", { name: "Retry" }).click();
  await saved(page);
  await page.reload();
  await expect(page.getByRole("main").locator("tbody tr")).toHaveCount(5);
  expect(await inTable(page)).toEqual(all);
});

test("a finding brought back after the list was reordered takes back its position, and a reload reads the same order", async ({
  page,
}) => {
  await fiveFindings(page);
  await sortManually(page);
  await deleteTicked(page, "F-002");

  // While the Undo is on offer, the last finding is moved to the top.
  const list = page.locator("#project-nav").getByRole("list", { name: "Findings" });
  await list.getByRole("link", { name: /Five/ }).focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press("Alt+ArrowUp");
  await expect.poll(() => inSidebar(page)).toEqual(["F-005", "F-001", "F-003", "F-004"]);

  // The finding returns second, where it stood, and no two findings share a place in storage.
  await undo(page).click();
  const order = ["F-005", "F-002", "F-001", "F-003", "F-004"];
  await expect.poll(() => inSidebar(page)).toEqual(order);
  await saved(page);
  const places = (await stored(page)).map((f) => f.order).sort();
  expect(places).toEqual([0, 1, 2, 3, 4]);

  await page.reload();
  await expect(page.getByRole("main").locator("tbody tr")).toHaveCount(5);
  await sortManually(page);
  expect(await inSidebar(page)).toEqual(order);
});

test("a filter lets go of the ticks on the rows it hides", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await newProject(page);
  for (const { title, score } of [
    { title: "One", score: "9.8" },
    { title: "Two", score: "7.5" },
    { title: "Three", score: "7.5" },
  ]) {
    await blankFinding(page, title);
    await page.getByLabel("CVSS vector or score").fill(score);
  }
  await overview(page);
  const main = page.getByRole("main");
  const filter = (name: string) =>
    main.getByRole("list", { name: "Findings by severity" }).getByRole("button", { name });

  // A Critical is ticked, then the list is narrowed to the Highs: its tick is let go.
  await box(page, "F-001").click();
  await expect(bar(page).getByRole("status")).toHaveText("1 finding selected");
  await filter("High").click();
  await expect(main.locator("tbody tr")).toHaveCount(2);
  await expect(bar(page)).toHaveCount(0);
  await filter("High").click();
  await expect(main.locator("tbody tr")).toHaveCount(3);
  await expect(box(page, "F-001")).not.toBeChecked();
  await expect(bar(page)).toHaveCount(0);

  // Ticked again, the Highs shown and all deleted: the bar does not come back for a row ticked long ago.
  await box(page, "F-001").click();
  await filter("High").click();
  await main.getByRole("checkbox", { name: "Select all findings" }).click();
  await expect(bar(page).getByRole("status")).toHaveText("2 findings selected");
  await bar(page).getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("dialog")).toContainText("F-002 and F-003 will be removed");
  await page.getByRole("dialog").getByRole("button", { name: "Delete 2 findings" }).click();
  await expect.poll(() => inTable(page)).toEqual(["F-001"]);
  await expect(bar(page)).toHaveCount(0);
  await expect(main.getByRole("checkbox", { checked: true })).toHaveCount(0);
});

test("while an Undo is on offer, a new finding does not take the ID it would bring back", async ({
  page,
}) => {
  await fiveFindings(page);
  await deleteTicked(page, "F-005");
  await blankFinding(page, "Six");
  await undo(page).click();
  await overview(page);
  const main = page.getByRole("main");
  await expect(main.locator("tbody tr")).toHaveCount(6);
  await expect(main.getByRole("row", { name: /Five/ })).toContainText("F-005");
  await expect(main.getByRole("row", { name: /Six/ })).toContainText("F-006");
  // The new finding stands after the one that was there before it.
  await sortManually(page);
  expect(await inSidebar(page)).toEqual(["F-001", "F-002", "F-003", "F-004", "F-005", "F-006"]);
});

test("a deleted finding's ID is not given again, after a reload or in a copy, until the findings are renumbered", async ({
  page,
}) => {
  await fiveFindings(page);
  await page.getByRole("main").getByRole("link", { name: "Five", exact: true }).click();
  await page.getByRole("button", { name: "Finding actions" }).click();
  await page.getByRole("menuitem", { name: "Delete finding" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete finding" }).click();
  await expect(page.getByText("Finding deleted")).toBeVisible();
  await saved(page);
  // The reload takes the Undo away: F-005 is gone for good, and its ID with it.
  await page.reload();
  await expect.poll(() => inSidebar(page)).toEqual(["F-001", "F-002", "F-003", "F-004"]);

  // A copy is made through a project file, so the file carries it too.
  const projectActions = async (action: string) => {
    await overview(page);
    await page.getByRole("button", { name: "Project actions" }).click();
    await page.getByRole("menuitem", { name: action }).click();
  };
  const original = page.url();
  await projectActions("Duplicate");
  await expect(page).not.toHaveURL(original);
  await blankFinding(page, "Six, in the copy");
  await expect.poll(() => inSidebar(page)).toEqual(["F-001", "F-002", "F-003", "F-004", "F-006"]);

  // Renumbering is the way to start the count afresh.
  await projectActions("Renumber findings");
  await page.getByRole("dialog").getByRole("button", { name: "Renumber" }).click();
  await expect.poll(() => inSidebar(page)).toEqual(["F-001", "F-002", "F-003", "F-004", "F-005"]);
  await blankFinding(page, "Next");
  await expect.poll(async () => (await inSidebar(page)).at(-1)).toBe("F-006");
});

test("a project deleted in another tab stays deleted, and this tab says so", async ({
  page,
  context,
}) => {
  await newProject(page);
  await blankFinding(page, "Open in two tabs");
  await saved(page);

  const other = await context.newPage();
  await other.goto("/#/projects");
  await other.getByRole("button", { name: /^Actions for/ }).click();
  await other.getByRole("menuitem", { name: "Delete" }).click();
  await other.getByRole("dialog").getByRole("button", { name: "Delete project" }).click();
  await expect(other.getByRole("heading", { name: "No projects yet" })).toBeVisible();

  // The next edit here is not written, and the screen does not go on as if it were.
  await page.getByLabel("Title").fill("Typed after it was deleted");
  await expect(page.getByText("This project does not exist in this browser.")).toBeVisible();
  await expect(page.getByText("deleted in another tab")).toBeVisible();
  expect(await storedTitles(page)).toEqual([]);
  await page.getByRole("link", { name: "Back to projects" }).click();
  await expect(page.getByRole("heading", { name: "No projects yet" })).toBeVisible();
  await other.reload();
  await expect(other.getByRole("heading", { name: "No projects yet" })).toBeVisible();
});
