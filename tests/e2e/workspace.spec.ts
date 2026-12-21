import { expect, test } from "@playwright/test";
import { newProject } from "./helpers";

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
  await nav.getByRole("button", { name: "Browse the library" }).click();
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
  await page.getByRole("button", { name: "Add finding" }).click();
  await page.getByRole("menuitem", { name: /From library/ }).click();
  await page.getByLabel("Search the library").fill("IDOR");
  await page.getByRole("dialog").getByRole("button", { name: "Add finding" }).click();
  const nav = page.locator("#project-nav");
  expect((await nav.boundingBox())?.width).toBeGreaterThan(250);

  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  const expand = page.getByRole("button", { name: "Expand sidebar" });
  await expect(expand).toBeVisible();
  await expect.poll(async () => (await nav.boundingBox())?.width).toBeLessThan(80);
  // Everything is still one click away: the finding, the report, a new finding.
  await expect(
    nav.getByRole("link", { name: "F-001 Insecure direct object reference" }),
  ).toBeVisible();
  await expect(nav.getByRole("button", { name: "Add finding" })).toBeVisible();
  await nav.getByRole("link", { name: "Report details" }).click();
  await expect(page).toHaveURL(/\/details$/);

  // The choice outlives a reload, and Ctrl+\ opens it again.
  await page.reload();
  await expect(expand).toBeVisible();
  await page.keyboard.press("Control+\\");
  await expect(page.getByRole("button", { name: "Collapse sidebar" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "External web application test" })).toBeVisible();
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
  // The opening is a small lift and fade, not a slide across the page.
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
  await page.getByRole("button", { name: "Browse the library" }).first().click();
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
