import { expect, type Page, test } from "@playwright/test";

/*
 * The pill that copies the sentence with which an AI agent sets itself up:
 * under the landing page's two buttons, and under the list of projects.
 */

const pill = (page: Page) =>
  page.getByRole("main").getByRole("button", { name: "Copy setup prompt for any MCP agent" });
const copied = (page: Page) =>
  page.getByRole("main").getByRole("button", { name: "Copied. Paste it into your agent." });
/** What a screen reader is told. */
const said = (page: Page) => page.getByRole("main").getByRole("status");

const sentence = (origin: string) =>
  `Read ${origin}/agent-setup/prompt.md and follow its steps to set up Findingsmith, so that you can write pentest findings into my reports.`;

/** A browser that does not let the page use the clipboard. */
const refuseClipboard = (page: Page) =>
  page.addInitScript(() => {
    navigator.clipboard.writeText = () =>
      Promise.reject(new DOMException("Write permission denied.", "NotAllowedError"));
  });

test.describe("where the clipboard can be used", () => {
  test.use({ permissions: ["clipboard-read", "clipboard-write"] });
  const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText());

  test("a click copies one sentence, says so, and the address in it is there to read", async ({
    page,
    request,
    baseURL,
  }) => {
    await page.goto("/");
    await expect(said(page)).toBeEmpty();
    await pill(page).click();
    await expect(copied(page)).toBeVisible();
    await expect(said(page)).toHaveText("Copied. Paste it into your agent.");
    const text = await clipboard(page);
    expect(text).toBe(sentence(baseURL ?? ""));

    const steps = await request.get(/https?:\S+/.exec(text)?.[0] ?? "");
    expect(steps.status()).toBe(200);
    expect(steps.headers()["content-type"]).toContain("text/markdown");
    expect(await steps.text()).toContain("# Set up Findingsmith for an AI agent");

    // It offers the sentence again after a while.
    await expect(pill(page)).toBeVisible();
    await expect(said(page)).toBeEmpty();
  });

  test("it works from the keyboard, which keeps its place", async ({ page, baseURL }) => {
    await page.goto("/");
    await page.getByRole("main").getByRole("button", { name: "Import project file" }).focus();
    await page.keyboard.press("Tab");
    await expect(pill(page)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(copied(page)).toBeFocused();
    expect(await clipboard(page)).toBe(sentence(baseURL ?? ""));
  });

  test("it is whole on every screen and moves nothing when it says that it copied", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    /** Where the first screen's words and buttons stand. */
    const boxes = () =>
      page.locator(".hero-words").evaluate((words) =>
        [...words.querySelectorAll("h1, p, button, ul")].map((el) => {
          const { x, y, width, height } = el.getBoundingClientRect();
          return { x, y, width, height };
        }),
      );
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      await expect(pill(page)).toBeInViewport({ ratio: 1 });
      await page.evaluate(() => document.fonts.ready);
      // Its words fit inside it.
      expect(await pill(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
      const before = await boxes();
      await pill(page).click();
      await expect(copied(page)).toBeVisible();
      expect(await boxes(), `${width}px`).toEqual(before);
    }
  });

  test("the list of projects offers it too", async ({ page, baseURL }) => {
    await page.goto("/#/projects");
    await pill(page).click();
    await expect(copied(page)).toBeVisible();
    expect(await clipboard(page)).toBe(sentence(baseURL ?? ""));
  });
});

test("where the clipboard is refused, the sentence is shown, selected, to copy by hand", async ({
  page,
  baseURL,
}) => {
  await refuseClipboard(page);
  await page.goto("/");
  await pill(page).click();
  const dialog = page.getByRole("dialog", { name: "Copy the setup prompt" });
  const text = dialog.getByRole("textbox", { name: "Setup prompt" });
  await expect(text).toHaveValue(sentence(baseURL ?? ""));
  await expect(text).toBeFocused();
  expect(
    await text.evaluate((el: HTMLTextAreaElement) =>
      el.value.slice(el.selectionStart, el.selectionEnd),
    ),
  ).toBe(sentence(baseURL ?? ""));
  // Nothing says that it was copied, and closing gives the focus back.
  await expect(copied(page)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(pill(page)).toBeFocused();
});

test("a refusal soon after a copy stays on screen until it is closed", async ({ page }) => {
  await page.clock.install();
  await page.addInitScript(() => {
    let presses = 0;
    navigator.clipboard.writeText = () =>
      presses++ === 0
        ? Promise.resolve()
        : Promise.reject(new DOMException("Write permission denied.", "NotAllowedError"));
  });
  await page.goto("/");
  await pill(page).click();
  await copied(page).click();
  const dialog = page.getByRole("dialog", { name: "Copy the setup prompt" });
  await expect(dialog).toBeVisible();
  await page.clock.runFor(10_000);
  await expect(dialog).toBeVisible();
});
