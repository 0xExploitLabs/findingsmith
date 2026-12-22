import { expect, type Page, test } from "@playwright/test";

/** The landing page scrolls inside its own frame, not the window. */
const scroller = (page: Page) => page.locator("[data-scroller]");
const scrolled = (page: Page) => scroller(page).evaluate((el) => Math.round(el.scrollTop));
const mark = (page: Page) =>
  page.getByRole("banner").getByRole("link", { name: "Findingsmith, home" });
/** The bar is in sight, or has left the page to its reader. */
const barShows = (page: Page, shows: boolean) =>
  expect(page.getByRole("banner")).toHaveCSS("opacity", shows ? "1" : "0");
const menu = (page: Page) => page.getByRole("dialog", { name: "Menu" });
const menuButton = (page: Page) => page.getByRole("banner").getByRole("button", { name: "Menu" });

/** The landing page, once the code that eases its wheel has arrived. */
async function open(page: Page, width = 1440) {
  await page.setViewportSize({ width, height: 800 });
  await page.goto("/");
  await expect(scroller(page)).toHaveClass(/lenis/);
  await page.mouse.move(width / 2, 450);
}

test("the bar leaves as the page is read down, returns as it turns up, and stays while in use", async ({
  page,
}) => {
  await open(page);
  await page.mouse.wheel(0, 600);
  await barShows(page, false);
  // Gone, it is not in the pointer's way: the page under it takes the click.
  const under = await mark(page).evaluate((el) => {
    const box = el.getBoundingClientRect();
    const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return Boolean(hit?.closest("main"));
  });
  expect(under).toBe(true);
  await page.mouse.wheel(0, -100);
  await barShows(page, true);

  // The pointer on it holds it, and so does the keyboard in it.
  await mark(page).hover();
  await page.mouse.wheel(0, 600);
  await expect.poll(() => scrolled(page)).toBe(1100);
  await barShows(page, true);
  await page.mouse.move(720, 450);
  await mark(page).focus();
  await page.mouse.wheel(0, 600);
  await expect.poll(() => scrolled(page)).toBe(1700);
  await barShows(page, true);
});

test("with reduced motion the bar stays where it is", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  // Once the page is as long as it gets.
  await expect(page.getByRole("heading", { name: "Questions" })).toBeAttached();
  await page.mouse.move(720, 450);
  await page.mouse.wheel(0, 600);
  await expect.poll(() => scrolled(page)).toBe(600);
  // Long enough for it to have gone, had it been going.
  await page.waitForTimeout(500);
  await barShows(page, true);
});

test("the keyboard finds the skip link in sight, and the bar after it, wherever the page has been read to", async ({
  page,
}) => {
  await open(page);
  await page.mouse.wheel(0, 1500);
  await expect.poll(() => scrolled(page)).toBe(1500);
  await barShows(page, false);
  await page.keyboard.press("Tab");
  const skip = page.getByRole("button", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Tab");
  await expect(mark(page)).toBeFocused();
  await barShows(page, true);
  // Reaching it has not moved the page.
  expect(await scrolled(page)).toBe(1500);
});

test("the bar's highlight goes to the link under the pointer and rests on the part being read", async ({
  page,
}) => {
  await open(page);
  const nav = page.getByRole("navigation", { name: "Main" });
  /** The link the highlight is drawn behind, or null while it does not show. */
  const lit = () =>
    nav.evaluate((el) => {
      const light = el.querySelector("span[aria-hidden]");
      if (!light || getComputedStyle(light).opacity !== "1") return null;
      // It is as wide as the group and cut down to one link: top, right, bottom, left.
      const [, right, , left] = getComputedStyle(light).clipPath.match(/[\d.]+(?=px)/g) ?? [];
      const box = light.getBoundingClientRect();
      const [from, to] = [box.left + Number(left), box.right - Number(right)];
      const under = [...el.querySelectorAll("a")].find((link) => {
        const at = link.getBoundingClientRect();
        return Math.abs(at.left - from) < 0.5 && Math.abs(at.right - to) < 0.5;
      });
      return under?.textContent ?? "between links";
    });
  const link = (name: string) => nav.getByRole("link", { name, exact: true });
  const away = () => page.mouse.move(720, 450);

  expect(await lit()).toBeNull();
  await link("Library").hover();
  await expect.poll(lit).toBe("Library");
  await away();
  await expect.poll(lit).toBeNull();

  await link("Report").click();
  await expect(link("Report")).toHaveAttribute("aria-current", "location");
  // Once the page is there: on the way, only the pointer keeps the bar.
  await expect(page.locator("#report")).toBeFocused();
  await away();
  await expect.poll(lit).toBe("Report");
  await link("FAQ").hover();
  await expect.poll(lit).toBe("FAQ");
  await away();
  await expect.poll(lit).toBe("Report");
  // The keyboard moves it as the pointer does.
  await link("Features").focus();
  await expect.poll(lit).toBe("Features");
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

    // What holds them sits evenly between the window's sides, and the button as far from its side as from its top.
    const bar = await mark(page).locator("xpath=..").boundingBox();
    const room = await scroller(page).evaluate((el) => el.clientWidth);
    if (!bar) throw new Error("the bar has no box");
    expect({ left: bar.x, right: room - bar.x - bar.width }).toEqual({ left: 8, right: 8 });
    expect(bar.x + bar.width - button.x - button.width).toBe(button.y - bar.y);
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
  await expect(menu(page).getByRole("link", { name: "Features" })).toBeFocused();
  for (const part of ["Features", "Library", "Report", "FAQ"]) {
    await expect(menu(page).getByRole("link", { name: part })).toBeInViewport({ ratio: 1 });
  }
  await expect(menu(page).getByRole("button", { name: "New project" })).toBeInViewport({
    ratio: 1,
  });

  // Tab goes round the menu and the bar above it, both ways, and never into the page behind.
  const stops = new Set<string>();
  for (const key of [...Array(11).fill("Tab"), ...Array(11).fill("Shift+Tab")]) {
    await page.keyboard.press(key);
    const stop = await page.evaluate(() => {
      const el = document.activeElement;
      return {
        name: el?.getAttribute("aria-label") ?? el?.textContent ?? "",
        held: Boolean(el?.closest("header, [role=dialog]")),
      };
    });
    expect(stop.held, `the keyboard stopped on "${stop.name}"`).toBe(true);
    stops.add(stop.name);
  }
  expect([...stops]).toEqual(
    expect.arrayContaining(["Menu", "Findingsmith, home", "New project", "04FAQ"]),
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

  // The way down took the bar; the first move up brings it back.
  await page.mouse.wheel(0, -60);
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
