import { expect, test } from "@playwright/test";
import { blankFinding, newProject, slash } from "./helpers";

test.describe("on a computer set to dark mode", () => {
  test.use({ colorScheme: "dark" });

  test("the tab icon is sky blue in both themes, and the browser bar follows the theme", async ({
    page,
  }) => {
    /**
     * The tile colour each tab icon draws, SVG and PNG alike, since a browser
     * may pick either; and the colour of the bar around the page.
     */
    const chrome = () =>
      page.evaluate(async () => {
        const tiles = await Promise.all(
          [...document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]')].map(async (link) => {
            const image = new Image();
            image.src = link.href;
            await image.decode();
            const canvas = document.createElement("canvas");
            canvas.width = canvas.height = 32;
            const context = canvas.getContext("2d");
            context?.drawImage(image, 0, 0, 32, 32);
            // The left edge, halfway down: tile, clear of the page and the rounded corners.
            const [r, g, b] = context?.getImageData(2, 16, 1, 1).data ?? [];
            return `rgb(${r}, ${g}, ${b})`;
          }),
        );
        return {
          tiles,
          bar: document.querySelector('meta[name="theme-color"]')?.getAttribute("content"),
        };
      });
    const sky = "rgb(41, 163, 255)";
    const light = { tiles: [sky, sky], bar: "#f8f8fa" };
    const dark = { tiles: [sky, sky], bar: "#0c0c10" };

    await page.goto("/");
    // The app opens light whatever the computer says.
    await expect.poll(chrome).toEqual(light);

    // A theme switch leaves the icon links alone, so the browser keeps the icon it has.
    const icons = () =>
      page.$$eval('link[rel="icon"]', (links) => links.map((l) => l.getAttribute("href")));
    const before = await icons();
    await page.getByRole("button", { name: "Switch to dark theme" }).first().click();
    await expect.poll(chrome).toEqual(dark);
    await page.getByRole("button", { name: "Switch to light theme" }).first().click();
    await expect.poll(chrome).toEqual(light);
    expect(await icons()).toEqual(before);

    // The choice is kept, and the bar is right before the app has loaded.
    await page.getByRole("button", { name: "Switch to dark theme" }).first().click();
    await page.reload();
    await expect.poll(chrome).toEqual(dark);

    // Even when the reload comes in the same instant as the click, before the cross-fade has begun.
    await expect(page.getByRole("button", { name: "Switch to light theme" }).first()).toBeVisible();
    await Promise.all([
      page.waitForEvent("load"),
      page.evaluate(() => {
        document.querySelector<HTMLElement>('button[aria-label="Switch to light theme"]')?.click();
        location.reload();
      }),
    ]);
    await expect.poll(chrome).toEqual(light);
  });
});

test("selected text is drawn in the theme's own colour, code included", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("debrief-scheme", "dark"));
  await newProject(page);
  await blankFinding(page, "Selection");
  const editor = page.locator("article .cm-content");
  await editor.locator(".cm-line", { hasText: "What is wrong and where" }).click();
  await page.keyboard.type("Send `X-Forwarded-Host` to it.");
  await page.keyboard.press("Enter");
  await slash(page, "code");
  await page.keyboard.type("GET / HTTP/1.1");
  await page.keyboard.press("Shift+ArrowUp");
  await page.keyboard.press("Shift+ArrowUp");
  await page.keyboard.press("Shift+ArrowUp");

  const colours = await page.evaluate(() => {
    const probe = document.createElement("div");
    probe.style.background = "var(--color-selection)";
    document.body.append(probe);
    const theme = getComputedStyle(probe).backgroundColor;
    probe.remove();
    const drawn = document.querySelector(".cm-selectionBackground");
    const code = document.querySelector(".cm-lp-codeline");
    return {
      theme,
      drawn: drawn ? getComputedStyle(drawn).backgroundColor : null,
      // Code must let the selection beneath it show through.
      codeAlpha: code
        ? Number(getComputedStyle(code).backgroundColor.match(/[\d.]+(?=\))/)?.[0])
        : 1,
    };
  });
  // CodeMirror's own default is a pale lavender that light text cannot be read on.
  expect(colours.drawn).toBe(colours.theme);
  expect(colours.drawn).not.toBe("rgb(215, 212, 240)");
  expect(colours.codeAlpha).toBeLessThan(1);
});

test("the site's filled buttons are one blue with one ink: the bar's, in both themes", async ({
  page,
}) => {
  const paint = (name: string) =>
    page.getByRole("button", { name }).evaluateAll((buttons) =>
      buttons
        .map((button) => getComputedStyle(button))
        // The filled ones: the footer's is plain text.
        .filter((style) => style.backgroundColor !== "rgba(0, 0, 0, 0)")
        .map((style) => `${style.backgroundColor} ${style.color}`),
    );
  const sky = "rgb(41, 163, 255) rgb(6, 22, 40)";

  for (const scheme of ["light", "dark"]) {
    await page.goto("/");
    await page.evaluate((s) => localStorage.setItem("debrief-scheme", s), scheme);
    await page.reload();
    // The bar's, the hero's and the one that closes the page.
    await page.getByRole("heading", { name: "Questions" }).scrollIntoViewIfNeeded();
    await expect.poll(() => paint("New project")).toEqual([sky, sky, sky]);
    // The projects page: its empty state's.
    await page.goto("/#/projects");
    await expect(page.getByRole("heading", { name: "No projects yet" })).toBeVisible();
    await expect.poll(() => paint("New project")).toEqual([sky]);
  }
});
