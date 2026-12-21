import { expect, type Page, test } from "@playwright/test";

/** The landing page scrolls inside its own frame, not the window. */
const scroller = (page: Page) => page.locator("[data-scroller]");

test("the finding editor is on the first screen, as a picture that takes no focus", async ({
  page,
}) => {
  await page.goto("/");
  const shot = page.getByRole("figure", { name: /^The finding editor: the findings in a sidebar/ });
  await expect(shot).toBeVisible();
  // At least its top third shows on a 900px-tall window, before any scrolling.
  const box = await shot.boundingBox();
  expect(box?.width).toBeGreaterThan(1000);
  expect((box?.y ?? 900) + (box?.height ?? 0) / 3).toBeLessThan(900);
  // The write-up under its title, and the details rail beside it.
  for (const text of ["SQL injection in the login form", "Steps to reproduce", "Affected assets"]) {
    await expect(shot).toContainText(text);
  }
  const picture = shot.locator("[inert]");
  await expect(picture).toHaveAttribute("aria-hidden", "true");
  // Nothing in it can be tabbed to: the next stop after the hero's buttons is past it.
  await page.getByRole("button", { name: "Import project file" }).focus();
  await page.keyboard.press("Tab");
  expect(await picture.evaluate((el) => el.contains(document.activeElement))).toBe(false);
});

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
    "Pentest reports,written like notes",
  );
});

test("the questions a tester asks first are answered", async ({ page }) => {
  await page.goto("/#faq");
  const faq = page.locator("#faq");
  const questions = [
    "Is it free?",
    "Where is my data?",
    "Does the PDF mention the tool?",
    "Can I use my own logo and colour?",
    "Which CVSS versions?",
    "Can I export to Word?",
    "Can a team work on one report?",
    "Does it work offline?",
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

test("the first load has neither the Markdown editor nor the PDF renderer", async ({ page }) => {
  const scripts: string[] = [];
  page.on("request", (r) => {
    if (r.resourceType() === "script") scripts.push(new URL(r.url()).pathname);
  });
  await page.goto("/");
  // The whole landing page, its tour included, read to the end.
  await page.getByRole("contentinfo").scrollIntoViewIfNeeded();
  await page.waitForLoadState("networkidle");
  const landing = new Set(scripts);
  expect([...landing].filter((s) => /Workspace|render/.test(s))).toEqual([]);

  // Opening a finding is what brings the editor in.
  await page.getByRole("button", { name: "New project" }).first().click();
  await page.getByLabel("Project name").fill("Load test");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Load test");
  expect(scripts.filter((s) => !landing.has(s)).length).toBeGreaterThan(0);
});

test("with reduced motion the page is at rest: nothing pinned, hidden or flapping", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("contentinfo").scrollIntoViewIfNeeded();
  await page.locator("#report").scrollIntoViewIfNeeded();
  const state = await page.evaluate(() => ({
    faint: [...document.querySelectorAll(".rise-in")].filter(
      (el) => getComputedStyle(el).opacity !== "1",
    ).length,
    // Not held: the section is no taller than what it shows.
    pinned: (document.getElementById("report")?.style.height ?? "") !== "",
    beating: [...document.querySelectorAll(".cicada-wing")].filter(
      (el) => getComputedStyle(el).animationName !== "none",
    ).length,
  }));
  expect(state).toEqual({ faint: 0, pinned: false, beating: 0 });
  // The pages can still be read, by scrolling the row itself.
  const run = page.locator(".report-run");
  expect(await run.evaluate((el) => getComputedStyle(el).overflowX)).toBe("auto");
});

test("the page moves with the wheel at once: no smoothing lags behind it", async ({ page }) => {
  await page.goto("/");
  await page.mouse.move(700, 450);
  await page.mouse.wheel(0, 600);
  // Native scrolling has moved the whole distance by the next frame or two.
  await expect
    .poll(() => scroller(page).evaluate((el) => el.scrollTop), { timeout: 500 })
    .toBe(600);
});

test("the cloud is different on every load and never covers the words", async ({ page }) => {
  // How many of the field's pixels are inked inside each box of the hero's words, and its picture.
  const read = () =>
    page.evaluate(() => {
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
  const pictures = new Set<string>();
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [320, 640],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await page.reload();
    await expect(page.getByRole("button", { name: "New project" }).first()).toBeVisible();
    // Once the faces have loaded and the words have risen into place.
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1500);
    const { inked, total, picture } = await read();
    expect(inked).toBe(0);
    // And there is a cloud: a good share of the screen is inked.
    expect(total).toBeGreaterThan(width * height * 0.12);
    pictures.add(picture);
  }
  await page.reload();
  pictures.add((await read()).picture);
  expect(pictures.size).toBe(4);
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

test("the source code is a click away, and the header fits a phone", async ({ page }) => {
  await page.goto("/");
  const repo = "https://github.com/0xExploitLabs/findingsmith";
  await expect(page.getByRole("link", { name: "Findingsmith on GitHub" })).toHaveAttribute(
    "href",
    repo,
  );
  await expect(page.getByRole("link", { name: "Source on GitHub", exact: true })).toHaveAttribute(
    "href",
    repo,
  );

  // Every pill of the header stays inside the screen, with the page's margin to spare.
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 700 });
    const right = await page
      .locator("header nav, header span.rounded-full")
      .evaluateAll((pills) => Math.max(...pills.map((p) => p.getBoundingClientRect().right)));
    expect(right).toBeLessThanOrEqual(width - 24);
    await expect(page.getByRole("button", { name: /Switch to/ })).toBeInViewport();
  }
});
