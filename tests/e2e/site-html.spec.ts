import { expect, type Page, test } from "@playwright/test";
import { newProject } from "./helpers";

/*
 * The landing page is in the site's HTML, for a reader that runs no script,
 * and the app attaches to it. These hold both ends: what the HTML says by
 * itself, and that a visitor never sees it where it does not belong.
 */

const HEADLINE = "Pentest reports, written like notes";
/** The file that starts the app, and the tour's code, which arrives after the first screen. */
const APP_SCRIPT = /\/assets\/main-[^/]+\.js$/;
const TOUR_SCRIPT = /\/assets\/Tour-[^/]+\.js$/;

/** Keeps a script from arriving until the returned function is called. Until then the page is its HTML alone. */
async function hold(page: Page, script: RegExp): Promise<() => void> {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(script, async (route) => {
    await held;
    await route.continue();
  });
  return release;
}

/** Everything the page reports as an error while it is open. */
function errorsOf(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(String(error)));
  return errors;
}

/** Marks an element of the HTML's page, to tell later whether the app kept it or drew another. */
const mark = (page: Page, selector: string) =>
  page.locator(selector).evaluate((el) => el.setAttribute("data-from-html", ""));
const kept = (page: Page, selector: string) => page.locator(`${selector}[data-from-html]`);

const barToggle = (page: Page) =>
  page.getByRole("banner").getByRole("button", { name: /^Switch to/ });

/** Where the bar and everything in it stand on the screen. */
const barBoxes = (page: Page) =>
  page.getByRole("banner").evaluate((el) =>
    [el, ...el.querySelectorAll("div, a, nav, button")].map((part) => {
      const { x, y, width, height } = part.getBoundingClientRect();
      return { part: part.textContent, x, y, width, height };
    }),
  );

/** The landing page's code has attached to the first screen: it sets the tab's title. */
const attached = (page: Page) =>
  expect(page).toHaveTitle("Findingsmith - pentest report writer", { timeout: 15_000 });

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the landing page is there to read, from its headline to its last question", async ({
    page,
  }) => {
    await page.goto("/");
    const headline = page.getByRole("heading", { level: 1 });
    await expect(headline).toBeVisible();
    // Read as text, the headline's two lines are words apart.
    expect(await headline.textContent()).toBe(HEADLINE);
    await expect(
      page.getByText("Write each finding in Markdown, start from a library of write-ups"),
    ).toBeVisible();
    for (const heading of [
      "From finding to PDF in three steps",
      "Write like notes",
      "Severity you can defend",
      "Checks before you send",
      /^A library of \d+ findings$/,
      "Structured the way consultancies write them",
      "Your client's data never leaves this browser",
      "Open a tab and write",
      "Questions",
    ]) {
      await expect(page.getByRole("heading", { level: 2, name: heading })).toBeVisible();
    }
    await expect(page.getByText("PwnDoc, SysReptor, Ghostwriter and WriteHat")).toBeVisible();
    // A question opens without script, and its answer is in the HTML either way.
    const faq = page.locator("#faq");
    await faq.getByText("Can I export to Word?").click();
    await expect(faq.getByText("Not yet. The report is a PDF only.")).toBeVisible();

    // Nothing waits, unseen, for an entrance that will not come.
    const unseen = await page.locator("[data-reveal], [data-reveal] > *, [data-hero]").evaluateAll(
      (els) =>
        els.filter((el) => {
          const style = getComputedStyle(el);
          return style.opacity !== "1" || style.visibility !== "visible";
        }).length,
    );
    expect(unseen).toBe(0);

    // The header's links are plain links to the page's parts, and the source is a link away.
    const nav = page.getByRole("navigation", { name: "Main" }).first();
    await expect(nav.getByRole("link", { name: "FAQ" })).toHaveAttribute("href", "#faq");
    await expect(page.getByRole("link", { name: "Read the source on GitHub" })).toHaveAttribute(
      "href",
      "https://github.com/0xExploitLabs/findingsmith",
    );
    // The mark is drawn: its shape is in the HTML, not put there by a script.
    const wing = page.getByRole("link", { name: "Findingsmith, home" }).locator("svg").first();
    expect((await wing.boundingBox())?.width).toBeGreaterThan(8);
    await expect(page.locator("#cicada-shape")).toHaveCount(1);
  });
});

test("the HTML alone holds one headline, the sections' words and data a crawler can parse", async ({
  request,
}) => {
  const html = await (await request.get("/")).text();
  expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
  for (const words of [
    "Pick it from the library, or start from a blank one.",
    "Build a CVSS 3.1 vector in the calculator or paste a 3.1 or 4.0 one",
    "The app makes no network request with report content.",
    "If several people edit one report at the same time, a server-based tool fits better.",
    "Yes, and open source under the MIT or Apache-2.0 licence.",
    "No account, no server",
  ]) {
    expect(html).toContain(words);
  }
  const data = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)?.[1];
  expect(JSON.parse(data ?? "")).toMatchObject({ "@type": "WebApplication", name: "Findingsmith" });
  // A browser with scripts turned off is told why the buttons do nothing.
  expect(/<noscript>([\s\S]*?)<\/noscript>/.exec(html)?.[1]).toContain(
    "Turn on JavaScript to write a report.",
  );
});

test("the app attaches to the HTML's page: the same elements, no errors, on a wide and a narrow screen and in the dark", async ({
  page,
}) => {
  const errors = errorsOf(page);
  for (const [width, scheme] of [
    [1440, "light"],
    [390, "light"],
    [1440, "dark"],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript((s) => localStorage.setItem("debrief-scheme", s), scheme);
    const release = await hold(page, APP_SCRIPT);
    await page.goto("/", { waitUntil: "commit" });
    await mark(page, "h1");
    await mark(page, "#faq");
    // The theme is the visitor's from the first paint, the header's toggle included.
    await expect(page.locator("html")).toHaveAttribute("data-scheme", scheme);
    if (width > 768) {
      const toggle = barToggle(page);
      await expect(toggle.locator(".lucide-sun")).toBeVisible({ visible: scheme === "dark" });
      await expect(toggle.locator(".lucide-moon")).toBeVisible({ visible: scheme === "light" });
    }
    await page.evaluate(() => document.fonts.ready);
    const boxes = await barBoxes(page);
    release();
    await attached(page);
    await expect(kept(page, "h1")).toBeVisible();
    // Nothing in the bar moves as the app takes it over.
    expect(await barBoxes(page)).toEqual(boxes);
    // The tour's code has arrived too once the report's parts answer a press.
    const part = page.locator("#report").getByRole("button").nth(2);
    await expect(async () => {
      await part.click();
      await expect(part).toHaveAttribute("aria-current", "step", { timeout: 1000 });
    }).toPass();
    await expect(kept(page, "#faq")).toHaveCount(1);
    await page.unrouteAll({ behavior: "wait" });
  }
  expect(errors).toEqual([]);
});

test("the hero waits, unseen, for its entrance, and stops waiting if the app is long in coming", async ({
  page,
}) => {
  // The page's clock stands still until it is moved on, so the wait is not a race.
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 60_000);
  await hold(page, APP_SCRIPT);
  await page.goto("/", { waitUntil: "commit" });
  const headline = page.locator("h1");
  await expect(headline).toBeAttached();
  await expect(headline).toBeHidden();
  // The header is there meanwhile.
  await expect(page.getByRole("link", { name: "Findingsmith, home" })).toBeVisible();
  await page.clock.runFor(1900);
  await expect(headline).toBeHidden();
  // Two seconds on, the words are read without their entrance.
  await page.clock.runFor(200);
  await expect(headline).toBeVisible();
  // The app's picture and the tour wait longer, then are shown as the HTML has them.
  const picture = page.locator('[data-hero="app"]');
  const faq = page.locator("#faq-title");
  await expect(picture).toBeHidden();
  await expect(faq).toBeHidden();
  await page.clock.runFor(4000);
  await expect(picture).toBeVisible();
  await expect(faq).toBeVisible();
});

test("the tour under the first screen is drawn when its code has arrived, with a screen's height held for it", async ({
  page,
}) => {
  const release = await hold(page, TOUR_SCRIPT);
  await page.goto("/");
  await attached(page);
  const faq = page.locator("#faq-title");
  await expect(faq).toBeAttached();
  await expect(faq).toBeHidden();
  const held = await page.locator(".tour").evaluate((el) => el.getBoundingClientRect().height);
  expect(held).toBe(900);
  release();
  await expect(faq).toBeVisible();
});

test("with reduced motion the HTML's words are at rest from the first paint, and the app's picture is seen once the app has fitted it to the screen", async ({
  page,
}) => {
  // Narrower than the picture is drawn: the app scales it to the room it has.
  await page.setViewportSize({ width: 900, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const release = await hold(page, APP_SCRIPT);
  await page.goto("/", { waitUntil: "commit" });
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 1000 });
  const picture = page.locator('[data-hero="app"]');
  await expect(picture).toBeHidden();
  release();
  await attached(page);
  await expect(picture).toBeVisible();
});

test("an address that points at a part of the page keeps the HTML's page, and lands on the part", async ({
  page,
}) => {
  const errors = errorsOf(page);
  const release = await hold(page, APP_SCRIPT);
  await page.goto("/#faq", { waitUntil: "commit" });
  await mark(page, "h1");
  release();
  await attached(page);
  await expect(page.locator("#faq-title")).toBeInViewport();
  await expect(kept(page, "h1")).toHaveCount(1);
  expect(errors).toEqual([]);
});

for (const [until, script] of [
  ["the app has attached", APP_SCRIPT],
  ["the tour's code has arrived", TOUR_SCRIPT],
] as const) {
  test(`a link to a part of the page followed before ${until} goes there, and the keyboard with it`, async ({
    page,
  }) => {
    const release = await hold(page, script);
    await page.goto("/", { waitUntil: "commit" });
    if (script === TOUR_SCRIPT) await attached(page);
    await page.getByRole("banner").getByRole("link", { name: "Report", exact: true }).click();
    release();
    await expect(page.locator("#report")).toBeFocused();
    await expect(page.locator("#report")).toBeInViewport();
    await expect(page).toHaveURL(/#report$/);
  });
}

test("the theme toggle pressed before the app has attached switches the theme the visitor has", async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem("debrief-scheme", "dark"));
  const release = await hold(page, APP_SCRIPT);
  await page.goto("/", { waitUntil: "commit" });
  await barToggle(page).click();
  await expect(page.locator("html")).toHaveAttribute("data-scheme", "dark");
  release();
  await expect(page.locator("html")).toHaveAttribute("data-scheme", "light");
});

test("a button pressed before the app has attached is pressed once it has", async ({ page }) => {
  const release = await hold(page, APP_SCRIPT);
  await page.goto("/", { waitUntil: "commit" });
  await page.getByRole("banner").getByRole("button", { name: "New project" }).click();
  await expect(page.getByLabel("Project name")).toBeHidden();
  release();
  await expect(page.getByLabel("Project name")).toBeVisible();
});

test("the agent setup pressed before the app has attached is copied once it has", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const errors = errorsOf(page);
  const release = await hold(page, APP_SCRIPT);
  await page.goto("/", { waitUntil: "commit" });
  const main = page.getByRole("main");
  await main.getByRole("button", { name: "Copy setup prompt for any MCP agent" }).click();
  release();
  await expect(main.getByRole("status")).toHaveText("Copied. Paste it into your agent.");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
    "/agent-setup/prompt.md",
  );
  expect(errors).toEqual([]);
});

test("a link into a project never shows the landing page first", async ({ page }) => {
  await newProject(page);
  const project = page.url();
  const errors = errorsOf(page);
  const release = await hold(page, APP_SCRIPT);
  // A new visit: the address is the project's from the start.
  await page.goto("about:blank");
  await page.goto(project, { waitUntil: "commit" });
  // The landing page is in the HTML, and stays out of sight.
  await expect(page.locator("footer.site-footer")).toBeAttached();
  await expect(page.locator("#root > *")).toBeHidden();
  release();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue(
    "External web application test",
  );
  await expect(page.getByRole("heading", { level: 1, name: HEADLINE })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a visitor with saved projects gets the landing page that lists them, never the empty one first", async ({
  page,
}) => {
  await newProject(page);
  const errors = errorsOf(page);
  const release = await hold(page, APP_SCRIPT);
  await page.goto("about:blank");
  await page.goto("/", { waitUntil: "commit" });
  await expect(page.locator("footer.site-footer")).toBeAttached();
  await expect(page.locator("#root > *")).toBeHidden();
  release();
  await expect(page.getByRole("heading", { name: "Pick up where you left off" })).toBeVisible();
  await expect(page.getByRole("banner").getByRole("link", { name: "Projects" })).toBeVisible();

  // With the last project gone, the next visit starts on the HTML's page again.
  await page.goto("/#/projects");
  await page.getByRole("button", { name: /^Actions for/ }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete project" }).click();
  await expect(page.getByRole("button", { name: /^Actions for/ })).toHaveCount(0);
  await page.unrouteAll({ behavior: "wait" });
  await hold(page, APP_SCRIPT);
  await page.goto("about:blank");
  await page.goto("/", { waitUntil: "commit" });
  await expect(page.getByRole("link", { name: "Findingsmith, home" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("the tour in the HTML is kept while its code is still on its way, though the page around it is drawn again", async ({
  page,
}) => {
  await newProject(page);
  // A browser that holds a project without the note of it, as one from before the note was kept:
  // it starts on the HTML's page, and the page around the tour is drawn again when the project is read.
  await page.addInitScript(() => {
    // Only the site's own pages have its storage: the blank page between two visits has none.
    if (location.protocol.startsWith("http")) localStorage.removeItem("findingsmith:projects");
  });
  const errors = errorsOf(page);
  const release = await hold(page, TOUR_SCRIPT);
  await page.goto("about:blank");
  await page.goto("/");
  await mark(page, "#faq");
  await expect(page.getByRole("heading", { name: "Pick up where you left off" })).toBeVisible();
  await expect(kept(page, "#faq")).toHaveCount(1);
  release();
  const part = page.locator("#report").getByRole("button").nth(2);
  await expect(async () => {
    await part.click();
    await expect(part).toHaveAttribute("aria-current", "step", { timeout: 1000 });
  }).toPass();
  await expect(kept(page, "#faq")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("the live demo's sample project is not the visitor's: the next visit starts on the HTML's page again", async ({
  page,
}) => {
  await page.goto("/");
  await attached(page);
  const demo = page.frameLocator("iframe").first();
  await expect(demo.getByText("External web application test").first()).toBeVisible({
    timeout: 20_000,
  });
  await hold(page, APP_SCRIPT);
  await page.goto("about:blank");
  await page.goto("/", { waitUntil: "commit" });
  await expect(page.getByRole("link", { name: "Findingsmith, home" })).toBeVisible();
});

test("on an Apple keyboard the shortcuts are written with its key, once the app has attached and in a project", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "platform", { get: () => "MacIntel" }),
  );
  const errors = errorsOf(page);
  const release = await hold(page, APP_SCRIPT);
  await page.goto("/", { waitUntil: "commit" });
  // The HTML is written before the keyboard is known.
  const search = page.locator("kbd").first();
  await expect(search).toHaveText("Ctrl K");
  release();
  await attached(page);
  await expect(search).toHaveText("⌘ K");
  await page.unrouteAll({ behavior: "wait" });

  await newProject(page);
  await expect(page.locator("kbd").first()).toHaveText("⌘ K");
  expect(errors).toEqual([]);
});

test("an address with no page answers 404 with a way back, and without the app", async ({
  page,
  request,
}) => {
  for (const address of ["/nope", "/p/abc", "/some/deep/address", "/assets/gone.js"]) {
    const answer = await request.get(address);
    expect(answer.status(), address).toBe(404);
    expect(await answer.text()).toContain("No page here");
  }
  const answer = await page.goto("/some/deep/address");
  expect(answer?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("No page here");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
  await expect(page.locator("script[src]")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Your projects" })).toHaveAttribute(
    "href",
    "/#/projects",
  );
  await page.getByRole("main").getByRole("link", { name: "Findingsmith", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(HEADLINE);

  // The app's own addresses live after the "#" and are untouched, and the demo's page is kept out of search results.
  expect((await request.get("/")).status()).toBe(200);
  const demo = await request.get("/demo.html");
  expect(demo.status()).toBe(200);
  expect(await demo.text()).toContain('<meta name="robots" content="noindex"');
});
