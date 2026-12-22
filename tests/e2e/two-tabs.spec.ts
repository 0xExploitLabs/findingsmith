import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { blankFinding, newProject, storedBodies, storedTitles } from "./helpers";

const saved = (page: Page) =>
  expect(page.locator("#project-nav").getByRole("status")).toHaveText("Saved in this browser");

const writeUp = (page: Page) => page.getByRole("main").locator(".cm-content").first();

/** The same address in a second tab, once it shows the finding. */
async function secondTab(page: Page, context: BrowserContext, title: string) {
  await saved(page);
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(other.getByLabel("Title")).toHaveValue(title);
  return other;
}

test("text written in one tab shows in the other, and an edit there does not undo it", async ({
  page,
  context,
}) => {
  await newProject(page);
  await blankFinding(page, "Open twice");
  const other = await secondTab(page, context, "Open twice");

  await writeUp(page).click();
  await page.keyboard.type("Written in the first tab. ");
  await saved(page);
  await expect(writeUp(other)).toContainText("Written in the first tab.");

  await other.getByLabel("Title").fill("Renamed in the second");
  await expect(page.getByLabel("Title")).toHaveValue("Renamed in the second");
  await expect.poll(() => storedTitles(page)).toEqual(["Renamed in the second"]);
  expect(await storedBodies(page)).toContain("Written in the first tab.");
});

test("typing on while the other tab catches up loses nothing", async ({ page, context }) => {
  await newProject(page);
  await blankFinding(page, "Open twice");
  const other = await secondTab(page, context, "Open twice");

  // Longer than the pause before a save, several times over, so the other tab hears of each.
  await writeUp(page).click();
  const words = ["one", "two", "three", "four", "five"];
  for (const word of words) {
    await page.keyboard.type(`${word} `);
    await expect(writeUp(other)).toContainText(word);
  }
  await saved(page);
  await saved(other);
  await expect(writeUp(page)).toContainText(words.join(" "));
  expect(await storedBodies(page)).toContain(words.join(" "));
});

test("a finding deleted in one tab stays deleted, and its ID is not given again in the other", async ({
  page,
  context,
}) => {
  await newProject(page);
  await blankFinding(page, "Kept");
  await blankFinding(page, "Deleted");
  const other = await secondTab(page, context, "Deleted");

  await page.getByRole("button", { name: "Finding actions" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  // The other tab was on it: it goes to the overview, as the first does.
  await expect(other).not.toHaveURL(/\/f\//);

  await blankFinding(other, "New");
  await expect(other.getByRole("main")).toContainText("F-003");
  // The save starts a moment after the last key.
  await expect.poll(async () => (await storedTitles(page)).sort()).toEqual(["Kept", "New"]);
});

test("the cursor stays where it was when the other tab edits the same write-up", async ({
  page,
  context,
}) => {
  await newProject(page);
  await blankFinding(page, "Open twice");
  await writeUp(page).click();
  await page.keyboard.type("Start end.");
  const other = await secondTab(page, context, "Open twice");
  for (let i = 0; i < " end.".length; i++) await page.keyboard.press("ArrowLeft");

  await writeUp(other).click();
  await other.keyboard.type("Added after. ");
  await expect(writeUp(page)).toContainText("Added after.");
  await page.keyboard.type(" middle");
  await expect(writeUp(page)).toContainText("Start middle end.");
  await expect(writeUp(other)).toContainText("Start middle end.");
});

test("an edit is saved as soon as the window is left", async ({ page }) => {
  await newProject(page);
  await blankFinding(page, "Before");
  await saved(page);
  // With the clock stopped, the pause before a save never ends.
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 60_000);
  await page.getByLabel("Title").fill("Typed, then another window");
  expect(await storedTitles(page)).toEqual(["Before"]);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await expect.poll(() => storedTitles(page)).toEqual(["Typed, then another window"]);
});
