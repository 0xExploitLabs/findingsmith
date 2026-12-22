import { expect, type Page, type Request, test } from "@playwright/test";

/** The landing page scrolls inside its own frame, not the window. */
const scroller = (page: Page) => page.locator("[data-scroller]");

test("the header's links lead to their parts of the page", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  for (const [link, heading] of [
    ["Features", "Write like notes"],
    ["Library", /^A library of \d+ findings$/],
    ["Report", "Structured the way consultancies write them"],
    ["FAQ", "Questions"],
  ] as const) {
    await nav.getByRole("link", { name: link, exact: true }).click();
    await expect(page.getByRole("heading", { name: heading })).toBeInViewport();
  }
  // The page stays the landing page: the links move within it.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Pentest reports, written like notes",
  );
});

test("the questions a tester asks first are answered", async ({ page }) => {
  await page.goto("/#faq");
  const faq = page.locator("#faq");
  const questions = [
    "Is it free?",
    "Where is my data?",
    "Does it work offline?",
    "Can an AI agent write the report?",
    "Which CVSS versions?",
    "Does the PDF mention the tool?",
    "Can I use my own logo and colour?",
    "Can I export to Word?",
    "Can a team work on one report?",
  ];
  await expect(faq.locator("summary")).toHaveText(questions);
  await expect(faq.getByText("No. The PDF carries no tool name and no watermark.")).toBeHidden();
  await faq.getByText("Does the PDF mention the tool?").click();
  await expect(faq.getByText("No. The PDF carries no tool name and no watermark.")).toBeVisible();
});

test("the report shows its pages in print order, and the scroll moves along them", async ({
  page,
}) => {
  await page.goto("/");
  const report = page.locator("#report");
  await expect(report.locator(".run-page [data-page]")).toHaveCount(6);
  expect(
    await report
      .locator(".run-page [data-page]")
      .evaluateAll((pages) => pages.map((p) => p.getAttribute("data-page"))),
  ).toEqual(["cover", "properties", "contents", "summary", "findings", "finding"]);

  // Held on screen, the vertical scroll slides the pages: at the end the finding is in view.
  const parts = report.getByRole("button");
  await page
    .getByRole("heading", { name: "Structured the way consultancies write them" })
    .scrollIntoViewIfNeeded();
  await expect(parts.first()).toHaveAttribute("aria-current", "step");
  const finding = report.locator("article.sheet");
  // The page as cut to A4: a long finding runs on past its foot.
  const findingPage = report.locator(".run-page").last();
  await expect(findingPage).not.toBeInViewport({ ratio: 0.9 });
  await parts.last().click();
  await expect(parts.last()).toHaveAttribute("aria-current", "step");
  await expect(findingPage).toBeInViewport({ ratio: 0.95 });
  // It is the sample finding, set as the PDF prints it.
  for (const part of [
    "Critical",
    "9.8",
    "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H",
    "POST https://app.example.com/login",
    "Steps to reproduce",
    "username=admin'--&password=x",
    "Remediation",
  ]) {
    await expect(finding).toContainText(part);
  }
  expect(await finding.evaluate((el) => getComputedStyle(el).fontFamily)).toContain("Report Sans");
});

test("the page itself loads neither the Markdown editor nor the PDF renderer, and a project loads none of the landing page", async ({
  page,
}) => {
  // What the page loads, apart from the hero's demo, which runs the editor in a frame of its own.
  const scripts: string[] = [];
  const inDemo: string[] = [];
  // What is still on its way. Playwright's own "networkidle" cannot say: it counts the demo
  // frame's document against the page and never takes it off, so once the demo has started
  // the page looks busy for good, with nothing in flight.
  const loading = new Set<Request>();
  let lastChange = Date.now();
  const landed = (r: Request) => {
    loading.delete(r);
    lastChange = Date.now();
  };
  page.on("requestfinished", landed);
  page.on("requestfailed", landed);
  page.on("request", (r) => {
    loading.add(r);
    lastChange = Date.now();
    if (r.resourceType() !== "script") return;
    (r.frame() === page.mainFrame() ? scripts : inDemo).push(new URL(r.url()).pathname);
  });
  /** Nothing is loading, and nothing has started or ended for half a second. */
  const quiet = () =>
    expect.poll(() => loading.size === 0 && Date.now() - lastChange > 500).toBe(true);
  await page.goto("/");
  // The whole landing page, its tour included, read to the end.
  await page.getByRole("contentinfo").scrollIntoViewIfNeeded();
  await quiet();
  const landing = new Set(scripts);
  expect([...landing].filter((s) => /Workspace|render/.test(s))).toEqual([]);
  // The demo never loads the PDF renderer either.
  expect(inDemo.filter((s) => /render|pdfjs/.test(s))).toEqual([]);

  // Opening a finding is what brings the editor in.
  await page.getByRole("button", { name: "New project" }).first().click();
  await page.getByLabel("Project name").fill("Load test");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Load test");
  expect(scripts.filter((s) => !landing.has(s)).length).toBeGreaterThan(0);

  // And a project opened on its own loads none of the landing page: not the page, nor the motion it carries.
  scripts.length = 0;
  await page.reload();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Load test");
  await quiet();
  expect(scripts.filter((s) => /Home|Tour|ScrollTrigger|smoothScroll/.test(s))).toEqual([]);
});

test("with reduced motion the page is at rest: nothing pinned, hidden, eased or flapping", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("contentinfo").scrollIntoViewIfNeeded();
  await page.locator("#report").scrollIntoViewIfNeeded();
  const state = await page.evaluate(() => ({
    // Nothing waits to arrive: every part that would is at full strength, whole and in its place.
    waiting: [
      ...document.querySelectorAll(
        "[data-reveal], [data-reveal] > *, [data-hero], [data-line] > *",
      ),
    ].filter((el) => {
      const style = getComputedStyle(el);
      return style.opacity !== "1" || style.clipPath !== "none" || style.transform !== "none";
    }).length,
    // Not held: the section is no taller than what it shows.
    pinned: (document.getElementById("report")?.style.height ?? "") !== "",
    beating: [...document.querySelectorAll(".cicada-wing")].filter(
      (el) => getComputedStyle(el).animationName !== "none",
    ).length,
  }));
  expect(state).toEqual({ waiting: 0, pinned: false, beating: 0 });
  // The pages can still be read, by scrolling the row itself.
  const run = page.locator(".report-run");
  expect(await run.evaluate((el) => getComputedStyle(el).overflowX)).toBe("auto");

  // And the wheel is not eased: the page has moved the whole distance by the next frame or two.
  await scroller(page).evaluate((el) => el.scrollTo(0, 0));
  await page.mouse.move(700, 450);
  await page.mouse.wheel(0, 600);
  await expect
    .poll(() => scroller(page).evaluate((el) => el.scrollTop), { timeout: 500 })
    .toBe(600);
});

test("the wheel is eased: the page glides the whole distance instead of jumping", async ({
  page,
}) => {
  await page.goto("/");
  // Once the first screen has arrived, and the code that eases the wheel with it.
  await expect(scroller(page)).toHaveClass(/lenis/);
  // The page notes its own steps: asked from here, a slow machine answers after the glide.
  const steps = await scroller(page).evaluateHandle((el) => {
    const seen: number[] = [];
    el.addEventListener("scroll", () => seen.push(Math.round(el.scrollTop)));
    return seen;
  });
  await page.mouse.move(700, 450);
  await page.mouse.wheel(0, 600);
  // It is seen on its way, and it ends exactly where the wheel sent it.
  await expect.poll(() => scroller(page).evaluate((el) => Math.round(el.scrollTop))).toBe(600);
  const onTheWay = (await steps.jsonValue()).filter((top) => top > 0 && top < 600);
  expect(onTheWay.length).toBeGreaterThan(1);

  // The keyboard scrolls natively, with no click in the page first, and the wheel carries on from where the keys left it.
  await expect(page.getByRole("heading", { name: "Questions" })).toBeAttached();
  const end = await scroller(page).evaluate((el) => el.scrollHeight - el.clientHeight);
  await page.keyboard.press("End");
  await expect.poll(() => scroller(page).evaluate((el) => Math.round(el.scrollTop))).toBe(end);
  await page.mouse.wheel(0, -300);
  await expect
    .poll(() => scroller(page).evaluate((el) => Math.round(el.scrollTop)))
    .toBe(end - 300);
});

test("a link to a part of the page, followed or reloaded, lands on it with nothing left hidden", async ({
  page,
}) => {
  await page.goto("/#library");
  const heading = page.getByRole("heading", { name: /^A library of \d+ findings$/ });
  await expect(heading).toBeInViewport();
  await page.reload();
  await expect(heading).toBeInViewport();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          [
            ...document.querySelectorAll("#library [data-reveal], #library [data-reveal] > *"),
          ].filter((el) => {
            const style = getComputedStyle(el);
            return style.opacity !== "1" || style.clipPath !== "none";
          }).length,
      ),
    )
    .toBe(0);
});

test("the header marks the part being read, and follows the page there", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.locator("[aria-current]")).toHaveCount(0);
  await nav.getByRole("link", { name: "Report", exact: true }).click();
  await expect(nav.getByRole("link", { name: "Report", exact: true })).toHaveAttribute(
    "aria-current",
    "location",
  );
  await expect(page).toHaveURL(/#report$/);
  // The keyboard carries on from the part it went to.
  await expect(page.locator("#report")).toBeFocused();
  await nav.getByRole("link", { name: "Features", exact: true }).click();
  await expect(nav.locator("[aria-current]")).toHaveText("Features");
});

test("a part followed the moment the page has it is reached, not stopped short of", async ({
  page,
}) => {
  // The lower half of the page comes late, once the eased scroll is running.
  await page.route(/\/assets\/Tour-.*\.js$/, async (route) => {
    await page.waitForTimeout(1500);
    await route.continue();
  });
  await page.goto("/");
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const follow = () => {
          const part = document.getElementById("report");
          if (!part?.checkVisibility()) return requestAnimationFrame(follow);
          document
            .querySelector('header a[href="#report"]')
            ?.dispatchEvent(
              new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }),
            );
          resolve();
        };
        follow();
      }),
  );
  await expect(page.locator("#report")).toBeFocused();
  await expect(
    page.getByRole("heading", { name: "Structured the way consultancies write them" }),
  ).toBeInViewport();
});

test("giving focus back to the header never moves the page", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("heading", { name: "Checks before you send" }).scrollIntoViewIfNeeded();
  const top = () => scroller(page).evaluate((el) => Math.round(el.scrollTop));
  await expect.poll(top).toBeGreaterThan(900);
  const before = await top();
  // The header's button opens the dialog; closing it hands the focus back to the button.
  await page.getByRole("banner").getByRole("button", { name: "New project" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("banner").getByRole("button", { name: "New project" })).toBeFocused();
  expect(await top()).toBe(before);
});

test("the keyboard can skip the header, and never stops on a part with nothing to scroll", async ({
  page,
}) => {
  await page.goto("/");
  await expect(scroller(page)).toHaveClass(/lenis/);
  await page.keyboard.press("Tab");
  const skip = page.getByRole("button", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("main").getByRole("button", { name: "New project" }).first(),
  ).toBeFocused();

  // Tab by tab down to the footer: every stop is a link, a button or a question, and the focus is never dropped.
  const stops = new Set<string>();
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate(() => {
      const el = document.activeElement;
      return { tag: el?.tagName ?? "", footer: Boolean(el?.closest("footer")) };
    });
    if (stop.footer) break;
    stops.add(stop.tag);
  }
  expect([...stops].sort()).toEqual(["A", "BUTTON", "SUMMARY"]);
});

test("the comparison shows all three of its columns on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 });
  await page.goto("/");
  const table = page.getByRole("table");
  await table.scrollIntoViewIfNeeded();
  for (const column of ["Findingsmith", "Self-hosted report platforms"]) {
    await expect(table.getByRole("columnheader", { name: column })).toBeInViewport({ ratio: 1 });
  }
  // Nothing of it lies past an edge to be scrolled to.
  expect(await table.evaluate((el) => el.scrollWidth - (el.parentElement?.clientWidth ?? 0))).toBe(
    0,
  );
});

test("the comparison sets our column apart, drawn once and exactly behind it", async ({ page }) => {
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 760 });
    await page.goto("/");
    const table = page.getByRole("table");
    await table.scrollIntoViewIfNeeded();
    const band = page.locator('[data-reveal="band"]');
    // It arrives whole, its pixels with it, and stays.
    await expect
      .poll(() =>
        band.evaluate((el) => [
          getComputedStyle(el).clipPath,
          ...[...el.querySelectorAll("i")].map((pixel) => getComputedStyle(pixel).opacity),
        ]),
      )
      .toEqual(["none", "1", "1", "1", "1", "1", "1"]);
    const [behind, column, whole] = await Promise.all([
      band.boundingBox(),
      table.getByRole("columnheader", { name: "Findingsmith" }).boundingBox(),
      table.boundingBox(),
    ]);
    expect(behind?.x).toBeCloseTo(column?.x ?? 0, 0);
    expect(behind?.width).toBeCloseTo(column?.width ?? 0, 0);
    expect(behind?.height).toBeCloseTo(whole?.height ?? 0, 0);
  }
});

/**
 * What each picture on the page shows at this moment. It is read in one pass in
 * the page, so no picture can change between being found and being measured.
 * The hero's picture turns into the app itself in a frame: once that shows, its
 * words are the ones in the frame's own document.
 */
function pictures(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll("main figure")]
      .filter((figure) => figure.getClientRects().length > 0)
      .map((figure) => {
        const live = [...figure.querySelectorAll("iframe")].find(
          (frame) => getComputedStyle(frame).visibility !== "hidden",
        );
        const shown = live ?? figure.querySelector("[inert]");
        const words = live ? live.contentDocument?.body.textContent : shown?.textContent;
        return {
          name: figure.querySelector("figcaption")?.textContent ?? "",
          live: live !== undefined,
          words: (words ?? "").trim().length,
          height: Math.round(shown?.getBoundingClientRect().height ?? 0),
        };
      }),
  );
}

test("every picture of the app shows the app, the CVSS calculator among them", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("contentinfo").scrollIntoViewIfNeeded();
  const cvss = page.getByRole("figure", { name: /^The CVSS calculator/ });
  for (const part of [
    "CVSS 3.1 calculator",
    "9.8",
    "Critical",
    "Attack vector",
    "Use this vector",
  ]) {
    await expect(cvss).toContainText(part);
  }
  // No frame on the page is empty: each holds text, at a height worth showing.
  const full = async () => {
    const all = await pictures(page);
    expect(all.length).toBeGreaterThanOrEqual(6);
    for (const picture of all) {
      expect(picture.words, picture.name).toBeGreaterThan(20);
      expect(picture.height, picture.name).toBeGreaterThan(80);
    }
    return all;
  };
  await full();
  // The first of them becomes the app itself, playing a session: it is as full then as it was as a picture.
  await expect(page.locator("main figure iframe")).toBeVisible();
  expect((await full()).filter((picture) => picture.live)).toHaveLength(1);
});

test("a pixel divider meets the report's colour field without a line between them", async ({
  page,
}) => {
  await page.goto("/");
  const report = page.locator("#report");
  await report.scrollIntoViewIfNeeded();
  // The edge of each divider that touches the field: every pixel solid, and all one colour.
  const edges = () =>
    page.evaluate(() => {
      const field = document.getElementById("report");
      const edge = (
        canvas: HTMLCanvasElement | null | undefined,
        y: (c: HTMLCanvasElement) => number,
      ) => {
        const data = canvas
          ?.getContext("2d")
          ?.getImageData(0, canvas ? y(canvas) : 0, canvas?.width ?? 1, 1).data;
        if (!data) return -1;
        let open = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] !== 255 || data[i] !== data[0] || data[i + 1] !== data[1]) open++;
        }
        return open;
      };
      return [
        edge(field?.previousElementSibling?.querySelector("canvas"), (c) => c.height - 1),
        edge(field?.nextElementSibling?.querySelector("canvas"), () => 0),
      ];
    });
  // The field drifts with time and with the scroll, so it is read at several of both.
  for (const delta of [0, 140, -90, 260, -200, 60]) {
    await page.mouse.move(700, 450);
    await page.mouse.wheel(0, delta);
    await page.waitForTimeout(300);
    expect(await edges()).toEqual([0, 0]);
  }
  // And the dividers lap the field, so no line of the page shows between them at any zoom.
  const gaps = await report.evaluate((field) => {
    const box = field.getBoundingClientRect();
    return [
      box.top - (field.previousElementSibling?.getBoundingClientRect().bottom ?? 0),
      (field.nextElementSibling?.getBoundingClientRect().top ?? 0) - box.bottom,
    ];
  });
  for (const gap of gaps) expect(gap).toBeLessThan(0);
});

test("a card shows its pixel corner under the pointer", async ({ page }) => {
  await page.goto("/");
  const card = page.getByRole("listitem").filter({ hasText: "Add a finding" });
  await card.scrollIntoViewIfNeeded();
  const pixel = card.locator(".pixel-corner i").first();
  await expect(pixel).toHaveCSS("opacity", "0");
  await card.hover();
  await expect(pixel).toHaveCSS("opacity", "1");
});

/** How many of the cloud's pixels are inked inside each box of the hero's words, and in all; and its picture. */
function cloud(page: Page) {
  return page.evaluate(() => {
    const canvas = document.querySelector("canvas");
    const ctx = canvas?.getContext("2d");
    const words = document.querySelector(".hero-words");
    if (!canvas || !ctx || !words) throw new Error("no hero");
    const field = canvas.getBoundingClientRect();
    const scale = canvas.width / field.width;
    let inked = 0;
    for (const child of words.children) {
      const box = child.getBoundingClientRect();
      const data = ctx.getImageData(
        Math.round((box.left - field.left) * scale),
        Math.round((box.top - field.top) * scale),
        Math.max(1, Math.round(box.width * scale)),
        Math.max(1, Math.round(box.height * scale)),
      ).data;
      for (let i = 3; i < data.length; i += 4) if (data[i]) inked++;
    }
    const all = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let total = 0;
    for (let i = 3; i < all.length; i += 4) if (all[i]) total++;
    return { inked, total, picture: canvas.toDataURL() };
  });
}

/** Once the hero's faces have loaded and its words have risen into place. */
async function heroSettled(page: Page) {
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1500);
}

test("the cloud is different on every load and never covers the words", async ({ page }) => {
  const pictures = new Set<string>();
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [320, 640],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await page.reload();
    await heroSettled(page);
    const { inked, total, picture } = await cloud(page);
    expect(inked).toBe(0);
    // And there is a cloud: a good share of the screen is inked.
    expect(total).toBeGreaterThan(width * height * 0.12);
    pictures.add(picture);
  }
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  pictures.add((await cloud(page)).picture);
  expect(pictures.size).toBe(4);
});

test("the cloud clears the words wherever the hero sits on the page", async ({ page }) => {
  // The hero pushed down: the clearing is measured from the cloud, not from the page's top.
  await page.addInitScript(() =>
    addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "[aria-labelledby='hero-title'] { margin-top: 40px !important }";
      document.head.append(style);
    }),
  );
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await heroSettled(page);
    expect((await cloud(page)).inked).toBe(0);
  }
});

test("the footer says where the organisation is found", async ({ page }) => {
  await page.goto("/");
  const footer = page.getByRole("contentinfo");
  for (const [name, url] of [
    ["GitHub", "https://github.com/0xExploitLabs"],
    ["LinkedIn", "https://www.linkedin.com/company/144596930/"],
    ["X", "https://x.com/0xExploitLabs"],
    ["Instagram", "https://www.instagram.com/0xexploitlabs/"],
    ["hello@0xexploitlabs.org", "mailto:hello@0xexploitlabs.org"],
  ] as const) {
    await expect(footer.getByRole("link", { name, exact: true })).toHaveAttribute("href", url);
  }
});

test("search engines and link previews find the page, its sitemap and its picture", async ({
  page,
  request,
}) => {
  const site = "https://findingsmith.0xexploitlabs.org";
  // Served as files, not as the app: an unknown address would answer with the page itself.
  const robots = await request.get("/robots.txt");
  expect(robots.headers()["content-type"]).toContain("text/plain");
  expect(await robots.text()).toContain(`Sitemap: ${site}/sitemap.xml`);
  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.headers()["content-type"]).toContain("xml");
  expect(await sitemap.text()).toContain(`<loc>${site}/</loc>`);

  await page.goto("/");
  const meta = (name: string) => page.locator(`meta[property="${name}"], meta[name="${name}"]`);
  await expect(meta("og:image")).toHaveAttribute("content", `${site}/og.png`);
  await expect(meta("twitter:card")).toHaveAttribute("content", "summary_large_image");
  const picture = await request.get("/og.png");
  expect(picture.headers()["content-type"]).toBe("image/png");
  const size = await page.evaluate(async () => {
    const img = new Image();
    img.src = "/og.png";
    await img.decode();
    return [img.naturalWidth, img.naturalHeight];
  });
  expect(size).toEqual([1200, 630]);
  const data = JSON.parse(
    (await page.locator('script[type="application/ld+json"]').textContent()) ?? "",
  );
  expect(data).toMatchObject({ "@type": "WebApplication", url: `${site}/` });
});

test("the footer leads on, at its full height", async ({ page }) => {
  await page.goto("/");
  const footer = page.getByRole("contentinfo");
  await footer.scrollIntoViewIfNeeded();
  expect((await footer.boundingBox())?.height).toBeGreaterThan(300);
  await footer.getByRole("link", { name: "Projects" }).click();
  await expect(page).toHaveURL(/#\/projects$/);
});

test("the source code is a click away", async ({ page }) => {
  await page.goto("/");
  for (const name of ["Read the source on GitHub", "Source on GitHub"]) {
    await expect(page.getByRole("link", { name, exact: true })).toHaveAttribute(
      "href",
      "https://github.com/0xExploitLabs/findingsmith",
    );
  }
});
