import { expect, type FrameLocator, type Locator, type Page, test } from "@playwright/test";

/* The landing page's hero: a picture of the app first, then the app itself, playing a session. */

const FIRST = "SQL injection in the login form";
const DRAFT = "Password reset tokens never expire";

const stage = (page: Page) =>
  page.getByRole("figure", { name: /^The finding editor: the findings in a sidebar/ });
const demo = (page: Page) => page.frameLocator('iframe[title^="Live demo"]');
const title = (app: FrameLocator) => app.getByLabel("Title", { exact: true });

/** Opens the landing page and waits for the demo to be playing by itself. */
async function playing(page: Page): Promise<FrameLocator> {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Take over" })).toBeVisible({ timeout: 30_000 });
  return demo(page);
}

/** Brings the whole app window on screen, clear of the page's floating header. */
async function inView(page: Page) {
  await page.locator("[data-scroller]").evaluate((scroller) => {
    const frame = document.querySelector('iframe[title^="Live demo"]');
    if (frame) scroller.scrollBy(0, frame.getBoundingClientRect().top - 90);
  });
}

/** Presses the real mouse on something in the demo, the way a visitor does over the playing app. */
async function press(page: Page, target: Locator) {
  await inView(page);
  const box = await target.boundingBox();
  if (!box) throw new Error("Nothing to press");
  await page.mouse.click(box.x + Math.min(80, box.width / 2), box.y + box.height / 2);
}

/** How many projects and findings this browser really holds. */
const stored = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open("debrief");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction(["projects", "findings"]);
          const projects = tx.objectStore("projects").count();
          const findings = tx.objectStore("findings").count();
          tx.oncomplete = () => resolve(projects.result + findings.result);
        };
      }),
  );

const MARKS = ["F-003", "Steps to reproduce", "Open the login page.", "302 Found", "v3.1", "S:U"];

/** Where each mark's text is drawn, from the top left corner of `root`. */
const drawnAt = (root: Locator) =>
  root.evaluate((el, marks) => {
    const origin = el.getBoundingClientRect();
    const texts = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const found = new Map<string, [number, number]>();
    for (let node = texts.nextNode(); node; node = texts.nextNode()) {
      const mark = marks.find((m) => node?.textContent?.trim() === m);
      if (!mark || found.has(mark)) continue;
      const range = el.ownerDocument.createRange();
      // The text itself, without the room around it.
      const lead = node.textContent?.search(/\S/) ?? 0;
      range.setStart(node, lead);
      range.setEnd(node, lead + mark.length);
      const rect = range.getClientRects()[0];
      if (rect) found.set(mark, [rect.left - origin.left, rect.top - origin.top]);
    }
    return marks.map((m) => found.get(m));
  }, MARKS);

test("the hero shows the app at once as a picture, and the live app takes its place without anything moving", async ({
  page,
}) => {
  // At rest, so the live app stays on the finding the picture shows.
  await page.emulateMedia({ reducedMotion: "reduce" });
  // The frame is held back, so the first screen is the picture alone.
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/demo.html", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/");
  const shot = stage(page);
  await expect(shot).toBeVisible();
  // At least its top third shows on a 900px-tall window, before any scrolling.
  const box = await shot.boundingBox();
  expect(box?.width).toBeGreaterThan(1000);
  expect((box?.y ?? 900) + (box?.height ?? 0) / 3).toBeLessThan(900);
  const picture = shot.locator("div[inert]");
  await expect(picture).toHaveAttribute("aria-hidden", "true");
  // The app as it is now: the findings, the write-up, and the rail as a plain list of properties.
  for (const text of [FIRST, "Steps to reproduce", "Severity", "Assets", "Status"]) {
    await expect(picture).toContainText(text);
  }
  await expect(picture).not.toContainText("Ready for the report");
  // Nothing in it can be tabbed to: the next stop after the hero's buttons is past it.
  await page.getByRole("button", { name: "Import project file" }).focus();
  await page.keyboard.press("Tab");
  expect(await picture.evaluate((el) => el.contains(document.activeElement))).toBe(false);

  // Where the picture draws a few pieces of text, from its sidebar to its rail.
  await page.evaluate(() => document.fonts.ready);
  const before = await drawnAt(picture);

  release();
  const app = demo(page);
  await expect(title(app)).toHaveValue(FIRST, { timeout: 30_000 });
  await expect(picture).toHaveCount(0);
  // The live app draws them in the same places, to the pixel.
  const after = await drawnAt(app.locator("body"));
  for (const [i, mark] of MARKS.entries()) {
    const was = before[i];
    const is = after[i];
    if (!was || !is) throw new Error(`"${mark}" is not drawn`);
    expect(Math.abs(was[0] - is[0]), mark).toBeLessThanOrEqual(1);
    expect(Math.abs(was[1] - is[1]), mark).toBeLessThanOrEqual(1);
  }
});

test("the demo plays a session by itself and starts again: a finding is picked, written, scored and printed", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const app = await playing(page);
  // It opens the draft and completes it with the app's own controls.
  await expect(title(app)).toHaveValue(DRAFT, { timeout: 15_000 });
  const writeUp = app.getByLabel("Finding write-up");
  await expect(writeUp).toContainText("The form accepts the old token and sets a new password.", {
    timeout: 15_000,
  });
  await expect(writeUp).toContainText("GET /reset?token=8f3a91c2 HTTP/1.1", { timeout: 15_000 });
  await expect(app.getByRole("button", { name: "Severity: High" })).toBeAttached({
    timeout: 15_000,
  });
  await expect(app.getByLabel("Affected asset 1")).toHaveValue("https://app.example.com/reset", {
    timeout: 15_000,
  });
  // Then its page, as the PDF prints it, with what was just written.
  const sheet = app.getByRole("dialog", { name: "F-003 as the PDF prints it" });
  for (const part of [
    "High",
    "7.5",
    "https://app.example.com/reset",
    "GET /reset?token=8f3a91c2",
  ]) {
    await expect(sheet).toContainText(part, { timeout: 15_000 });
  }
  // And over again, from the report as it was.
  await expect(title(app)).toHaveValue(FIRST, { timeout: 20_000 });
  await expect(sheet).toHaveCount(0);
  await expect(app.locator('#project-nav a[href$="/f/f3"]')).toContainText("Low");
  await expect(page.getByRole("button", { name: "Take over" })).toBeVisible();
});

test("a click takes the demo over where it is, and the app just works", async ({ page }) => {
  const app = await playing(page);
  // The first click already does what it was aimed at: it opens that finding.
  await press(page, app.locator('#project-nav a[href$="/f/f4"]'));
  await expect(title(app)).toHaveValue("Invoices of other customers can be read");
  await expect(page.getByText("Yours to try. Nothing here is saved.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Take over" })).toHaveCount(0);

  // The editor is the real one: typing, the slash menu, a table.
  const writeUp = app.getByLabel("Finding write-up");
  await writeUp.getByText("The invoice API returns").click();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Typed by a visitor.");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/table");
  await page.keyboard.press("Enter");
  await expect(writeUp).toContainText("Typed by a visitor.");
  await expect(writeUp.locator("table")).toHaveCount(1);

  // So are the details: a score sets the severity, and the list follows.
  await app.getByLabel("CVSS vector or score").fill("9.8");
  await expect(app.getByRole("button", { name: "Severity: Critical" })).toBeVisible();
  await app.getByRole("button", { name: /^Status:/ }).click();
  await app.getByRole("menuitemradio", { name: "Fixed", exact: true }).click();
  await expect(app.getByRole("button", { name: "Status: Fixed" })).toBeVisible();
  await app.getByLabel("Affected asset 1").fill("https://app.example.com/api");
  await expect(app.locator('#project-nav a[href$="/f/f4"]')).toContainText("Critical, Fixed");

  // Replay starts over from the report as it was.
  await page.getByRole("button", { name: "Replay" }).click();
  await expect(page.getByRole("button", { name: "Take over" })).toBeVisible();
  await expect(app.locator('#project-nav a[href$="/f/f4"]')).toContainText("Medium");
  await expect(app.locator('#project-nav a[href$="/f/f4"]')).not.toContainText("Fixed");
});

test.describe("on a tablet, with a finger", () => {
  test.use({ hasTouch: true, viewport: { width: 1180, height: 820 } });

  /** Taps something in the demo, the way a finger does over the playing app. */
  async function tap(page: Page, target: Locator) {
    await inView(page);
    const box = await target.boundingBox();
    if (!box) throw new Error("Nothing to tap");
    await page.touchscreen.tap(box.x + Math.min(80, box.width / 2), box.y + box.height / 2);
  }

  test("a tap takes the demo over and does what it was aimed at, once", async ({ page }) => {
    const app = await playing(page);
    await tap(page, app.locator('#project-nav a[href$="/f/f4"]'));
    await expect(title(app)).toHaveValue("Invoices of other customers can be read");
    await expect(page.getByText("Yours to try. Nothing here is saved.")).toBeVisible();

    // A tap on something that toggles must land once: twice would shut the menu again.
    await page.getByRole("button", { name: "Replay" }).tap();
    await expect(page.getByRole("button", { name: "Take over" })).toBeVisible();
    await tap(page, app.getByRole("button", { name: "Finding actions" }));
    await expect(app.getByRole("menuitem", { name: "Duplicate" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Take over" })).toHaveCount(0);
    // And the menu stays for the next tap.
    const findings = app.locator('#project-nav a[href*="/f/"]');
    const before = await findings.count();
    await tap(page, app.getByRole("menuitem", { name: "Duplicate" }));
    await expect(findings).toHaveCount(before + 1);
  });
});

test("a press into the playing write-up puts the cursor where it landed", async ({ page }) => {
  const app = await playing(page);
  await press(page, app.getByLabel("Finding write-up").getByText("Open the login page."));
  await page.keyboard.press("End");
  await page.keyboard.type(" Then wait.");
  await expect(app.getByLabel("Finding write-up")).toContainText("Open the login page. Then wait.");
});

test("nothing done in the demo is saved, downloaded or leaves the page", async ({ page }) => {
  const app = await playing(page);
  const steps = await page.evaluate(() => history.length);
  let downloads = 0;
  page.on("download", () => downloads++);
  await press(page, app.locator('#project-nav a[href$="/f/f2"]'));
  await title(app).fill("Changed in the demo");
  await app.getByRole("button", { name: "Hide side panel" }).click();

  // The way back to the projects stays shut, and says how to get there.
  await app.getByRole("link", { name: "Projects" }).click();
  const toast = app.locator(".toaster");
  await expect(toast).toContainText("The demo is this one report.");
  await expect(title(app)).toHaveValue("Changed in the demo");

  // A download is not started.
  await app.getByRole("link", { name: "Overview" }).click();
  await app.getByRole("button", { name: "Project actions" }).click();
  await app.getByRole("menuitem", { name: "Export project file" }).click();
  await expect(toast).toContainText("Downloads are off in the demo.");

  // The preview is the open finding's printed page, with the one way to a real project.
  await app.locator('#project-nav a[href$="/f/f2"]').click();
  await app
    .locator("#project-nav")
    .getByRole("link", { name: /^Preview and export/ })
    .click();
  const sheet = app.getByRole("dialog", { name: /as the PDF prints it$/ });
  await expect(sheet).toContainText("Changed in the demo");
  await sheet.getByRole("button", { name: "New project" }).click();
  await expect(page.getByLabel("Project name")).toBeVisible();

  expect(downloads).toBe(0);
  await expect(page).toHaveURL(/\/$|\/#\/$/);
  // The page's history has not grown, and this browser holds nothing of it.
  expect(await page.evaluate(() => history.length)).toBe(steps);
  expect(await stored(page)).toBe(0);
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
});

test("an edit made just before the report is left is there when it opens again", async ({
  page,
}) => {
  const app = await playing(page);
  await press(page, app.locator('#project-nav a[href$="/f/f2"]'));
  await expect(title(app)).toHaveValue("Stored cross-site scripting in order notes");
  // The demo leads straight back into the report: it is left and opened before the edit is stored.
  const projects = await app.getByRole("link", { name: "Projects" }).elementHandle();
  await title(app).fill("Changed in the demo");
  await projects?.evaluate((link: HTMLElement) => link.click());
  await expect(app.locator(".toaster")).toContainText("The demo is this one report.");
  await expect(title(app)).toHaveValue("Changed in the demo");
});

test("the playing demo keeps out of the keyboard's way, and can be taken over and skipped with it", async ({
  page,
}) => {
  const app = await playing(page);
  // The last stop before the demo.
  const setup = page.getByRole("button", { name: "Copy setup prompt for any MCP agent" });
  await setup.focus();
  // The script opens a finding and types: the focus stays where the visitor left it.
  await expect(title(app)).toHaveValue(DRAFT, { timeout: 15_000 });
  await expect(app.getByLabel("Finding write-up")).toContainText("The form accepts");
  await expect(setup).toBeFocused();
  // Nothing of it is read out while it plays, and Tab goes past it.
  await expect(page.locator('iframe[title^="Live demo"]')).toHaveAttribute("inert", "");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Take over" })).toBeFocused();

  // Taking over hands the app to the keyboard: Tab now walks its controls.
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Replay" })).toBeVisible();
  await page.keyboard.press("Tab");
  expect(await app.locator("body").evaluate((body) => body.contains(document.activeElement))).toBe(
    true,
  );
  expect(await app.locator(":focus").count()).toBe(1);

  // And it can be skipped whole: the stop before it leads past it.
  await setup.focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Skip the demo" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Replay" })).toBeFocused();
});

test("with reduced motion nothing plays: the demo rests on its first finding, ready to use", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const app = demo(page);
  await expect(page.getByText("A live demo, yours to try. Nothing here is saved.")).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByRole("button", { name: "Take over" })).toHaveCount(0);
  // Long enough for the script to have opened another finding, had it run.
  await page.waitForTimeout(3500);
  await expect(title(app)).toHaveValue(FIRST);
  // It is the app, usable as it is.
  await inView(page);
  await app.locator('#project-nav a[href$="/f/f5"]').click();
  await expect(title(app)).toHaveValue("Session cookie set without the Secure flag");
  await app.getByLabel("CVSS vector or score").fill("3.1");
  await expect(app.getByRole("button", { name: "Severity: Low" })).toBeVisible();
  // Asked to, it plays once.
  await page.getByRole("button", { name: "Play" }).click();
  await expect(page.getByRole("button", { name: "Take over" })).toBeVisible();
  await expect(title(app)).toHaveValue(DRAFT, { timeout: 15_000 });
});

test("left alone for a minute, the demo plays again from the report as it was", async ({
  page,
}) => {
  await page.clock.install();
  const app = await playing(page);
  await press(page, app.locator('#project-nav a[href$="/f/f4"]'));
  await app.getByLabel("CVSS vector or score").fill("9.8");
  await expect(app.locator('#project-nav a[href$="/f/f4"]')).toContainText("Critical");
  // Half a minute is not yet long enough: it is still the visitor's.
  await page.clock.fastForward(30_000);
  await expect(page.getByRole("button", { name: "Replay" })).toBeVisible();
  await page.clock.fastForward(40_000);
  await expect(page.getByRole("button", { name: "Take over" })).toBeVisible();
  await expect(app.locator('#project-nav a[href$="/f/f4"]')).toContainText("Medium");
});

test("the script waits while the demo is off screen", async ({ page }) => {
  const app = await playing(page);
  // Scrolled away before the script has opened the draft, it does not go on.
  await page.getByRole("contentinfo").scrollIntoViewIfNeeded();
  await page.waitForTimeout(4000);
  await expect(title(app)).toHaveValue(FIRST);
  await page.locator("[data-scroller]").evaluate((scroller) => scroller.scrollTo(0, 0));
  await expect(title(app)).toHaveValue(DRAFT, { timeout: 15_000 });
});

test("opened by itself, the demo's page changes its theme and goes on answering", async ({
  page,
}) => {
  await page.goto("/demo.html");
  const heading = page.getByLabel("Title", { exact: true });
  await expect(heading).toHaveValue(FIRST);
  // With no page around it, the frame has no theme to follow but its own.
  await page.getByRole("button", { name: "Switch to dark theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-scheme", "dark");
  // It still answers: a finding opens, and the theme goes back.
  await page.locator('#project-nav a[href$="/f/f2"]').click();
  await expect(heading).toHaveValue("Stored cross-site scripting in order notes");
  await page.getByRole("button", { name: "Switch to light theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-scheme", "light");
});

test("on a phone the hero is a picture of the finding, and no editor is loaded", async ({
  page,
}) => {
  const scripts: string[] = [];
  page.on("request", (r) => {
    if (r.resourceType() === "script") scripts.push(new URL(r.url()).pathname);
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const shot = stage(page);
  await expect(shot).toBeVisible();
  for (const text of [FIRST, "Critical", "9.8", "Description"]) {
    await expect(shot).toContainText(text);
  }
  await expect(shot.locator("[inert]")).toHaveAttribute("aria-hidden", "true");
  // It fits the screen with the page's margin on both sides, and nothing scrolls sideways.
  const box = await shot.boundingBox();
  expect(box?.x).toBe(24);
  expect(box?.width).toBe(342);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.waitForLoadState("networkidle");
  await expect(page.locator("iframe")).toHaveCount(0);
  expect(scripts.filter((s) => /Workspace|Frame|demo/.test(s))).toEqual([]);
});
