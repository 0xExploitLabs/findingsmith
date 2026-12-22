import { expect, type Page, test } from "@playwright/test";
import { newProject } from "./helpers";

/** The landing page scrolls inside its own frame, not the window. */
const scroller = (page: Page) => page.locator("[data-scroller]");
const scrolled = (page: Page) => scroller(page).evaluate((el) => Math.round(el.scrollTop));
const mark = (page: Page) =>
  page.getByRole("banner").getByRole("link", { name: "Findingsmith, home" });
/** The field's blue, and the ink that is set on it. */
const FIELD = "rgb(41, 163, 255)";
const ON_FIELD = "rgb(6, 22, 40)";
const menu = (page: Page) => page.getByRole("dialog", { name: "Menu" });
const menuButton = (page: Page) => page.getByRole("banner").getByRole("button", { name: "Menu" });

/** The landing page, once the code that eases its wheel has arrived. */
async function open(page: Page, width = 1440) {
  await page.setViewportSize({ width, height: 800 });
  await page.goto("/");
  await expect(scroller(page)).toHaveClass(/lenis/);
  await page.mouse.move(width / 2, 450);
}

test("the bar stays where it is while the page is read, down and up", async ({ page }) => {
  await open(page);
  const top = async () => (await mark(page).boundingBox())?.y;
  const before = await top();
  await page.mouse.wheel(0, 1500);
  await expect.poll(() => scrolled(page)).toBe(1500);
  expect(await top()).toBe(before);
  await expect(mark(page)).toBeInViewport({ ratio: 1 });
  await page.mouse.wheel(0, -400);
  await expect.poll(() => scrolled(page)).toBe(1100);
  expect(await top()).toBe(before);
});

test("the bar is three pieces with the page between them, at every width that shows its links", async ({
  page,
}) => {
  await newProject(page);
  for (const width of [768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    const header = page.getByRole("banner");
    const nav = page.getByRole("navigation", { name: "Main" });
    await expect(header.getByRole("link", { name: "Projects" })).toBeVisible();
    const boxes = [];
    for (const piece of [
      mark(page),
      nav,
      header.getByRole("button", { name: "New project" }).locator("xpath=.."),
    ]) {
      await expect(piece).toBeInViewport({ ratio: 1 });
      boxes.push(await piece.boundingBox());
    }
    const [name, parts, actions] = boxes;
    if (!name || !parts || !actions) throw new Error("a piece of the bar has no box");
    // In that order, on one line, each clear of the next.
    expect(parts.x - (name.x + name.width)).toBeGreaterThanOrEqual(8);
    expect(actions.x - (parts.x + parts.width)).toBeGreaterThanOrEqual(8);
    expect(new Set(boxes.map((box) => box && box.y + box.height / 2)).size).toBe(1);
    // Nothing reaches past the window's side.
    expect(
      await scroller(page).evaluate((el) => el.scrollWidth - el.clientWidth),
      `at ${width}px`,
    ).toBe(0);
  }
});

test("the keyboard finds the skip link in sight, and the bar after it, wherever the page has been read to", async ({
  page,
}) => {
  await open(page);
  await page.mouse.wheel(0, 1500);
  await expect.poll(() => scrolled(page)).toBe(1500);
  await page.keyboard.press("Tab");
  const skip = page.getByRole("button", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Tab");
  await expect(mark(page)).toBeFocused();
  // Reaching it has not moved the page.
  expect(await scrolled(page)).toBe(1500);
});

test("a link under the pointer is a block of the field's blue in its ink, and the part being read is marked", async ({
  page,
}) => {
  await open(page);
  const nav = page.getByRole("navigation", { name: "Main" });
  const link = (name: string) => nav.getByRole("link", { name, exact: true });

  await expect(link("Library")).not.toHaveCSS("background-color", FIELD);
  await link("Library").hover();
  await expect(link("Library")).toHaveCSS("background-color", FIELD);
  await expect(link("Library")).toHaveCSS("color", ON_FIELD);
  await page.mouse.move(720, 450);
  await expect(link("Library")).not.toHaveCSS("background-color", FIELD);

  await expect(nav.locator("[aria-current]")).toHaveCount(0);
  await link("Report").click();
  await expect(page.locator("#report")).toBeFocused();
  await expect(nav.locator("[aria-current]")).toHaveText("Report");
  // The mark is the brand's pixel before the name, and only the part being read shows it.
  const pixel = (name: string) => link(name).locator("span[aria-hidden]");
  await expect(pixel("Report")).toHaveCSS("opacity", "1");
  await expect(pixel("FAQ")).toHaveCSS("opacity", "0");
});

test("on a phone the bar holds the name, the action and a menu button a thumb can hit", async ({
  page,
}) => {
  await page.goto("/");
  const header = page.getByRole("banner");
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 700 });
    const boxes = [];
    for (const part of [
      mark(page),
      header.getByRole("button", { name: "New project" }),
      menuButton(page),
    ]) {
      await expect(part).toBeInViewport({ ratio: 1 });
      boxes.push(await part.boundingBox());
    }
    const [name, action, button] = boxes;
    if (!name || !action || !button) throw new Error("a part of the bar has no box");
    // In that order, none over another.
    expect(action.x).toBeGreaterThanOrEqual(name.x + name.width);
    expect(button.x).toBeGreaterThanOrEqual(action.x + action.width);
    expect(Math.min(button.width, button.height)).toBeGreaterThanOrEqual(44);

    // The two pieces that hold them sit as far from the window's sides as from its top, and the
    // button as far inside its piece on the right as from the piece's top.
    const left = await mark(page).boundingBox();
    const right = await menuButton(page).locator("xpath=..").boundingBox();
    const room = await scroller(page).evaluate((el) => el.clientWidth);
    if (!left || !right) throw new Error("a piece of the bar has no box");
    expect({ left: left.x, right: room - right.x - right.width, top: left.y }).toEqual({
      left: 16,
      right: 16,
      top: 16,
    });
    expect(right.x + right.width - button.x - button.width).toBe(button.y - right.y);
    // The bar's parts are not shown on a phone: the menu has them.
    await expect(page.getByRole("navigation", { name: "Main" })).toBeHidden();
  }
});

test("the menu covers the page and keeps the keyboard and the wheel to itself until Escape", async ({
  page,
}) => {
  await open(page, 390);
  const fromRight = (page: Page) =>
    menuButton(page).evaluate((el) => {
      const box = el.getBoundingClientRect();
      const room = el.closest("[data-scroller]")?.clientWidth ?? 0;
      return { right: room - box.right, top: box.top, width: box.width, height: box.height };
    });
  const before = await fromRight(page);
  await menuButton(page).click();
  await expect(menu(page)).toBeVisible();
  await expect(menuButton(page)).toHaveAttribute("aria-expanded", "true");
  // The control that shuts it is where the one that opened it was. Measured from the page's
  // right edge: a headless browser hides the scrollbar but keeps its room under a held page.
  expect(await fromRight(page)).toEqual(before);
  // It is a sheet of the field's blue, 12px inside the window, with the bar's mark still on it.
  const sheet = await menu(page).boundingBox();
  const room = await scroller(page).evaluate((el) => ({ w: el.clientWidth, h: el.clientHeight }));
  expect(sheet).toEqual({ x: 12, y: 12, width: room.w - 24, height: room.h - 24 });
  await expect(menu(page)).toHaveCSS("background-color", FIELD);
  await expect(menu(page)).toHaveCSS("clip-path", "inset(0px round 12px)");
  await expect(mark(page)).toBeInViewport({ ratio: 1 });
  await expect(mark(page)).toHaveCSS("color", ON_FIELD);
  await expect(menu(page).getByRole("link", { name: "Features" })).toHaveCSS("color", ON_FIELD);
  await expect(menu(page).getByRole("link", { name: "Features" })).toBeFocused();
  for (const part of ["Features", "Library", "Report", "FAQ"]) {
    await expect(menu(page).getByRole("link", { name: part })).toBeInViewport({ ratio: 1 });
  }
  await expect(menu(page).getByRole("button", { name: "New project" })).toBeInViewport({
    ratio: 1,
  });

  // Tab goes round the menu and the bar it stands in, both ways, and never into the page behind.
  const stops = new Set<string>();
  for (const key of [...Array(11).fill("Tab"), ...Array(11).fill("Shift+Tab")]) {
    await page.keyboard.press(key);
    const stop = await page.evaluate(() => {
      const el = document.activeElement;
      return {
        name: el?.getAttribute("aria-label") ?? el?.textContent ?? "",
        held: Boolean(el?.closest("header")),
      };
    });
    expect(stop.held, `the keyboard stopped on "${stop.name}"`).toBe(true);
    stops.add(stop.name);
  }
  expect([...stops]).toEqual(
    expect.arrayContaining(["Menu", "Findingsmith, home", "New project", "FAQ"]),
  );

  // The page behind holds still under the wheel and the keys.
  await page.mouse.wheel(0, 600);
  await page.keyboard.press("PageDown");
  await page.waitForTimeout(500);
  expect(await scrolled(page)).toBe(0);

  await page.keyboard.press("Escape");
  await expect(menu(page)).toBeHidden();
  await expect(menuButton(page)).toBeFocused();
  await expect(menuButton(page)).toHaveAttribute("aria-expanded", "false");
  await page.mouse.wheel(0, 600);
  await expect.poll(() => scrolled(page)).toBe(600);
});

test("a link in the menu shuts it and goes to its part, which the menu then marks", async ({
  page,
}) => {
  await open(page, 390);
  await menuButton(page).click();
  await menu(page).getByRole("link", { name: "Report" }).click();
  await expect(menu(page)).toBeHidden();
  await expect(page).toHaveURL(/#report$/);
  await expect(
    page.getByRole("heading", { name: "Structured the way consultancies write them" }),
  ).toBeInViewport();
  // The keyboard carries on from the part it went to.
  await expect(page.locator("#report")).toBeFocused();

  await menuButton(page).click();
  await expect(menu(page).locator("[aria-current]")).toHaveText(/Report/);
});

test("the menu carries the theme and the action, and the action hands focus back to the menu's button", async ({
  page,
}) => {
  await open(page, 390);
  await menuButton(page).click();
  await menu(page).getByRole("button", { name: "Switch to dark theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-scheme", "dark");
  await expect(menu(page)).toBeVisible();

  await menu(page).getByRole("button", { name: "New project" }).click();
  await expect(page.getByLabel("Project name")).toBeVisible();
  await expect(menu(page)).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(menuButton(page)).toBeFocused();
});

test("a window wide enough for the bar's own links shuts the menu and frees the page", async ({
  page,
}) => {
  await open(page, 390);
  await menuButton(page).click();
  await expect(menu(page)).toBeVisible();
  await page.setViewportSize({ width: 1024, height: 800 });
  await expect(menuButton(page)).toBeHidden();
  await expect(
    page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Features" }),
  ).toBeVisible();
  await page.mouse.wheel(0, 600);
  await expect.poll(() => scrolled(page)).toBe(600);
});
