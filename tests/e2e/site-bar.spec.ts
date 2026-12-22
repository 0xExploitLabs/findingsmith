import { expect, type Page, test } from "@playwright/test";
import { newProject } from "./helpers";

/** The landing page scrolls inside its own frame, not the window. */
const scroller = (page: Page) => page.locator("[data-scroller]");
const scrolled = (page: Page) => scroller(page).evaluate((el) => Math.round(el.scrollTop));
const bar = (page: Page) => page.getByRole("banner");
const mark = (page: Page) => bar(page).getByRole("link", { name: "Findingsmith, home" });
/** The one box that holds everything in the bar. */
const box = (page: Page) => mark(page).locator("xpath=..");
const nav = (page: Page) => bar(page).getByRole("navigation", { name: "Main" });
const menu = (page: Page) => page.getByRole("dialog", { name: "Menu" });
const menuButton = (page: Page) => bar(page).getByRole("button", { name: "Menu" });

/** The landing page, once the code that eases its wheel has arrived. */
async function open(page: Page, width = 1440) {
  await page.setViewportSize({ width, height: 800 });
  await page.goto("/");
  await expect(scroller(page)).toHaveClass(/lenis/);
  await page.mouse.move(width / 2, 450);
}

for (const [name, path] of [
  ["the landing page", "/"],
  ["a plain page", "/compare/"],
] as const) {
  test(`the bar of ${name} is one solid box as wide as the content, and stays in place as the page is read`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 800 });
    await page.goto(path);
    if (path === "/") await expect(scroller(page)).toHaveClass(/lenis/);
    await page.mouse.move(720, 450);
    const room = await bar(page).evaluate((el) => el.clientWidth);
    // The page's grid is 1240px with 24px at each side. The page shows on both sides of the box and over it.
    const whole = { x: (room - 1192) / 2, y: 8, width: 1192, height: 56 };
    expect(await box(page).boundingBox()).toEqual(whole);
    await expect(box(page)).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(bar(page)).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    /** Whether the page, not the bar, takes a click beside the box. */
    const besideIsPage = () =>
      page.evaluate(() => !document.elementFromPoint(40, 36)?.closest("header"));
    expect(await besideIsPage()).toBe(true);

    const top = await page.locator("h1").evaluate((el) => el.getBoundingClientRect().top);
    const moved = () =>
      page.locator("h1").evaluate((el, from) => from - el.getBoundingClientRect().top, top);
    await page.mouse.wheel(0, 1500);
    await expect.poll(moved).toBeCloseTo(1500, 0);
    expect(await box(page).boundingBox()).toEqual(whole);
    await expect(bar(page)).toHaveCSS("opacity", "1");
    expect(await besideIsPage()).toBe(true);
    await page.mouse.wheel(0, -400);
    await expect.poll(moved).toBeCloseTo(1100, 0);
    expect(await box(page).boundingBox()).toEqual(whole);
  });
}

test("the parts sit at the box's centre, between the name and the action, at every width that shows them", async ({
  page,
}) => {
  const action = bar(page)
    .getByRole("button", { name: "New project" })
    .or(bar(page).getByRole("link", { name: "Open the app" }));
  /** How far the parts are from the box's centre, once what the box holds is in order and inside it. */
  const offCentre = async () => {
    await expect(action).toBeInViewport({ ratio: 1 });
    const [name, parts, last, whole] = await Promise.all([
      mark(page).boundingBox(),
      nav(page).boundingBox(),
      action.boundingBox(),
      box(page).boundingBox(),
    ]);
    if (!name || !parts || !last || !whole) throw new Error("a part of the bar has no box");
    expect(parts.x).toBeGreaterThan(name.x + name.width);
    expect(last.x).toBeGreaterThan(parts.x + parts.width);
    // The action is as far from the box's side as from its top.
    expect(whole.x + whole.width - last.x - last.width).toBe(last.y - whole.y);
    return parts.x + parts.width / 2 - whole.x - whole.width / 2;
  };
  for (const path of ["/", "/compare/"]) {
    for (const width of [768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      expect(await offCentre(), `${path} at ${width}`).toBeCloseTo(0, 0);
    }
  }
  // A saved project adds its link beside the action. The narrowest window has no room to
  // keep the parts at the centre then, and they give way to it.
  await newProject(page);
  for (const [width, off] of [
    [768, -29],
    [1024, 0],
  ] as const) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    const projects = bar(page).getByRole("link", { name: "Projects" });
    await expect(projects).toBeVisible();
    expect(await offCentre(), `with a project at ${width}`).toBeCloseTo(off, 0);
    const [parts, link] = await Promise.all([nav(page).boundingBox(), projects.boundingBox()]);
    expect(link?.x).toBeGreaterThan((parts?.x ?? 0) + (parts?.width ?? 0));
  }
});

test("the projects page has the box with the name and the theme, and no parts or menu", async ({
  page,
}) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/#/projects");
    await expect(mark(page)).toBeVisible();
    await expect(bar(page).getByRole("button")).toHaveCount(1);
    await expect(bar(page).getByRole("button", { name: /^Switch to/ })).toBeVisible();
    await expect(nav(page)).toHaveCount(0);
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

test("the bar's highlight goes to the link under the pointer and rests on the part being read", async ({
  page,
}) => {
  await open(page);
  /** The link the highlight is drawn behind, or null while it does not show. */
  const lit = () =>
    nav(page).evaluate((el) => {
      const light = el.querySelector("span[aria-hidden]");
      if (!light || getComputedStyle(light).opacity !== "1") return null;
      // It is as wide as the group and cut down to one link: top, right, bottom, left.
      const [, right, , left] = getComputedStyle(light).clipPath.match(/[\d.]+(?=px)/g) ?? [];
      const group = light.getBoundingClientRect();
      const [from, to] = [group.left + Number(left), group.right - Number(right)];
      const under = [...el.querySelectorAll("a")].find((link) => {
        const at = link.getBoundingClientRect();
        return Math.abs(at.left - from) < 0.5 && Math.abs(at.right - to) < 0.5;
      });
      return under?.textContent ?? "between links";
    });
  const link = (name: string) => nav(page).getByRole("link", { name, exact: true });
  const away = () => page.mouse.move(720, 450);

  expect(await lit()).toBeNull();
  await link("Library").hover();
  await expect.poll(lit).toBe("Library");
  await away();
  await expect.poll(lit).toBeNull();

  await link("Report").click();
  await expect(link("Report")).toHaveAttribute("aria-current", "location");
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

test("on a plain page, which runs no script, the link under the pointer lights up by itself", async ({
  page,
}) => {
  await page.goto("/compare/");
  const link = nav(page).getByRole("link", { name: "Library", exact: true });
  const clear = "rgba(0, 0, 0, 0)";
  await expect(link).toHaveCSS("background-color", clear);
  await link.hover();
  await expect(link).not.toHaveCSS("background-color", clear);
  await page.mouse.move(720, 450);
  await expect(link).toHaveCSS("background-color", clear);
});

test("on a phone the bar holds the name, the action and a menu button a thumb can hit", async ({
  page,
}) => {
  await page.goto("/");
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 700 });
    const boxes = [];
    for (const part of [
      mark(page),
      bar(page).getByRole("button", { name: "New project" }),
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
    const whole = await box(page).boundingBox();
    const room = await scroller(page).evaluate((el) => el.clientWidth);
    if (!whole) throw new Error("the bar has no box");
    expect({ left: whole.x, right: room - whole.x - whole.width }).toEqual({ left: 8, right: 8 });
    expect(whole.x + whole.width - button.x - button.width).toBe(button.y - whole.y);
    // The bar's parts are not shown on a phone: the menu has them.
    await expect(nav(page)).toBeHidden();
  }
});

test("the menu covers the page and keeps the keyboard and the wheel to itself until Escape", async ({
  page,
}) => {
  await open(page, 390);
  const fromRight = (page: Page) =>
    menuButton(page).evaluate((el) => {
      const at = el.getBoundingClientRect();
      const room = el.closest("[data-scroller]")?.clientWidth ?? 0;
      return { right: room - at.right, top: at.top, width: at.width, height: at.height };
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
  await expect(nav(page).getByRole("link", { name: "Features" })).toBeVisible();
  await page.mouse.wheel(0, 600);
  await expect.poll(() => scrolled(page)).toBe(600);
});
