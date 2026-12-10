import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

async function newProject(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).first().click();
  // A name is all a new project asks for.
  await expect(page.getByRole("dialog").getByRole("textbox")).toHaveCount(1);
  await page.getByLabel("Project name").fill("External web application test");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue(
    "External web application test",
  );
}

/** The client is optional: it is added to the project when the report states one. */
async function setClient(page: Page, client: string) {
  await page.locator("#project-nav").getByRole("link", { name: "Report details" }).click();
  await page.getByRole("button", { name: "Add property" }).click();
  await page.getByRole("menuitem", { name: /Client/ }).click();
  await page.getByLabel("Client", { exact: true }).fill(client);
}

async function pdfText(path: string) {
  const doc = await getDocument({ data: new Uint8Array(await readFile(path)) }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const content = await (await doc.getPage(i)).getTextContent();
    pages.push(content.items.map((item) => ("str" in item ? item.str : "")).join(" "));
  }
  const { info } = (await doc.getMetadata()) as { info: Record<string, string> };
  // Styled runs (syntax colours, bold) are separate items; join them as a reader sees them.
  return { text: pages.join(" ").replace(/\s+/g, " "), info, numPages: doc.numPages };
}

/** Every run of text in the PDF with the size it is set at, in reading order. */
async function pdfRuns(path: string) {
  const doc = await getDocument({ data: new Uint8Array(await readFile(path)) }).promise;
  const runs: { text: string; size: number }[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const content = await (await doc.getPage(i)).getTextContent();
    for (const item of content.items) {
      if ("str" in item && item.str.trim()) {
        runs.push({
          text: item.str,
          size: Math.round(Math.hypot(item.transform[2], item.transform[3]) * 10) / 10,
        });
      }
    }
  }
  return runs;
}

/** Opens the PDF view, names the author and downloads the report. */
async function downloadPdf(page: Page): Promise<string> {
  await page.locator("#project-nav").getByRole("link", { name: "Export PDF" }).click();
  await page.getByLabel("Prepared by").fill("Kestrel Security");
  await expect(page.locator('iframe[title="Report preview"]')).toBeVisible({ timeout: 30_000 });
  const download = page.waitForEvent("download", (d) =>
    d.suggestedFilename().endsWith("-test.pdf"),
  );
  await page.getByRole("button", { name: "Download PDF" }).click();
  return (await download).path();
}

async function blankFinding(page: Page, title: string) {
  await page.getByRole("button", { name: "Add finding" }).click();
  await page.getByRole("menuitem", { name: /Blank finding/ }).click();
  // The project overview has a title too: wait until the new finding is the page.
  await expect(page).toHaveURL(/\/f\//);
  await page.getByLabel("Title").fill(title);
}

/** The Markdown of every finding, as IndexedDB holds it. */
function storedBodies(page: Page): Promise<string> {
  return page.evaluate(
    () =>
      new Promise<string>((resolve, reject) => {
        const open = indexedDB.open("debrief");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const all = open.result.transaction("findings").objectStore("findings").getAll();
          all.onerror = () => reject(all.error);
          all.onsuccess = () =>
            resolve(all.result.map((finding: { body: string }) => finding.body).join("\n"));
        };
      }),
  );
}

/** The title of every finding, as IndexedDB holds it. */
function storedTitles(page: Page): Promise<string[]> {
  return page.evaluate(
    () =>
      new Promise<string[]>((resolve, reject) => {
        const open = indexedDB.open("debrief");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const all = open.result.transaction("findings").objectStore("findings").getAll();
          all.onerror = () => reject(all.error);
          all.onsuccess = () => resolve(all.result.map((f: { title: string }) => f.title));
        };
      }),
  );
}

/** Types a slash command and Enter with no pause, as a fast typist does. */
async function slash(page: Page, command: string) {
  await page.keyboard.type(`/${command}`);
  await page.keyboard.press("Enter");
}

test("the overview ends on the typeset page and a footer that leads on", async ({ page }) => {
  await page.goto("/");
  const footer = page.getByRole("contentinfo");
  await footer.scrollIntoViewIfNeeded();
  // The footer keeps its height: it used to be squeezed to a sliver by its flex parent.
  expect((await footer.boundingBox())?.height).toBeGreaterThan(300);

  // The pinned section resolves into the sample finding, set as the PDF prints it.
  await page.getByRole("heading", { name: "Built to be read" }).scrollIntoViewIfNeeded();
  const sheet = page.locator("article.sheet");
  await expect(
    sheet.getByRole("heading", { name: "SQL injection in the login form" }),
  ).toBeVisible();
  await expect(sheet).toContainText("Critical");
  await expect(sheet).toContainText("Remediation");

  // The footer waits under the page until the page lifts off it, so a link in
  // it that takes focus brings the footer out.
  await page.locator("#root > div").evaluate((el) => el.scrollTo({ top: 0, behavior: "instant" }));
  const projects = footer.getByRole("link", { name: "Projects" });
  await projects.focus();
  await expect(projects).toBeInViewport({ ratio: 1 });
  await projects.click();
  await expect(page).toHaveURL(/#\/projects$/);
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

test("the sample finding is a whole page, as the report prints it", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("heading", { name: "Built to be read" }).scrollIntoViewIfNeeded();
  const sheet = page.locator("article.sheet");
  for (const part of [
    "Critical",
    "9.8",
    "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H",
    "POST https://app.example.com/login",
    "Description",
    "Steps to reproduce",
    "Evidence",
    "username=admin'--&password=x",
    "Impact",
    "Remediation",
  ]) {
    await expect(sheet).toContainText(part);
  }
  // Set in the report's own face, and beside it the cover and the contents.
  expect(await sheet.evaluate((el) => getComputedStyle(el).fontFamily)).toContain("Report Sans");
  await expect(page.locator(".report-page[data-page]")).toHaveCount(3);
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

test("with reduced motion the page is at rest: nothing pinned, hidden or flapping", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  // The headline shows the phrase it is labelled with, and stays.
  const shown = page.locator('h1 [data-face="1"]');
  await expect(shown.first()).toBeVisible();
  await expect(page.locator('h1 [data-face="0"]').first()).toBeHidden();
  // Every section is in place before any scrolling, and the report is not pinned.
  const state = await page.evaluate(() => ({
    faint: [...document.querySelectorAll(".rise-in")].filter(
      (el) => getComputedStyle(el).opacity !== "1",
    ).length,
    pinned: (document.querySelector(".report-show")?.clientHeight ?? 0) > window.innerHeight * 1.6,
    smooth: document.querySelector(".lenis") !== null,
    curtain: document.querySelector("footer[data-curtain]") !== null,
    beating: [...document.querySelectorAll(".cicada-wing")].filter(
      (el) => getComputedStyle(el).animationName !== "none",
    ).length,
  }));
  expect(state).toEqual({ faint: 0, pinned: false, smooth: false, curtain: false, beating: 0 });
  await page.getByRole("heading", { name: "Built to be read" }).scrollIntoViewIfNeeded();
  await expect(page.getByRole("link", { name: "Open your projects" })).toBeVisible();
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

test("the source code is a click away, and the header fits a phone", async ({ page }) => {
  await page.goto("/");
  const repo = "https://github.com/0xExploitLabs/findingsmith";
  await expect(page.getByRole("link", { name: "Findingsmith on GitHub" })).toHaveAttribute(
    "href",
    repo,
  );
  await expect(page.getByRole("link", { name: "Source on GitHub" })).toHaveAttribute("href", repo);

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

test("the projects page lists every project and opens its report", async ({ page }) => {
  await newProject(page);
  await page.getByRole("link", { name: "Projects" }).click();
  await expect(page.getByRole("heading", { name: "Projects" })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "External web application test", exact: true }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Report for External web application test" }).click();
  await expect(page.getByRole("heading", { name: "Report" })).toBeVisible();
  await expect(page.locator('iframe[title="Report preview"]')).toBeVisible({ timeout: 30_000 });

  // The overview offers the same project again, and the way back to all of them.
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Pick up where you left off" })).toBeVisible();
  await page.getByRole("link", { name: "Your project", exact: true }).click();
  await expect(page).toHaveURL(/#\/projects$/);
});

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

test("a new project opens on the library, and the report's own text has a place of its own", async ({
  page,
}) => {
  await newProject(page);
  const nav = page.locator("#project-nav");
  const main = page.getByRole("main");
  await expect(
    main.getByRole("heading", { name: "Start from a finding that is already written" }),
  ).toBeVisible();
  // The sidebar lists findings; the report's text is no longer an entry above them.
  await expect(nav).not.toContainText("Summary, scope and details");
  await expect(nav.getByRole("navigation", { name: "Report" }).getByRole("link")).toHaveText([
    "Report details",
    "Export PDF",
  ]);

  // A category opens the library on that category, a starting point on that finding.
  await main.getByRole("button", { name: /^Authentication/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("option")).toHaveCount(8);
  await page.keyboard.press("Escape");
  await main.getByRole("button", { name: /^SQL injection/ }).click();
  await expect(dialog.getByRole("heading", { name: "SQL injection" })).toBeVisible();
  await dialog.getByRole("button", { name: "Add finding" }).click();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("SQL injection");

  // The overview now lists the finding, and leads on to the report's two sides.
  await nav.getByRole("link", { name: "External web application test" }).click();
  await expect(main.getByRole("link", { name: /SQL injection/ })).toContainText("Critical");
  await expect(main).toContainText("Executive summary to write");
  await main.getByRole("link", { name: "Report details" }).click();
  await expect(page).toHaveURL(/\/details$/);
  await expect(page.getByRole("heading", { name: "Report", exact: true })).toBeVisible();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue(
    "External web application test",
  );
  const editor = page.locator("article .cm-content");
  await expect(editor).toContainText("Executive summary");
  await editor.locator(".cm-line", { hasText: "What was tested, how it held up" }).click();
  await page.keyboard.type("The application held up well.");
  await expect(editor).not.toContainText("What was tested, how it held up");

  await page.getByRole("link", { name: "PDF", exact: true }).click();
  await expect(page).toHaveURL(/\/report$/);
  await expect(page.getByText("Executive summary is written")).toBeVisible();
});

test("a blank finding says what each section is for, and what it still needs", async ({ page }) => {
  await newProject(page);
  await page.getByRole("button", { name: "Add finding" }).click();
  await page.getByRole("menuitem", { name: /Blank finding/ }).click();
  const article = page.locator("article");
  await expect(article).toContainText("Needs a title, a write-up and a CVSS score");
  const editor = article.locator(".cm-content");
  await expect(editor).toContainText("What is wrong and where, in a paragraph or two.");
  await expect(editor).toContainText("How to fix it, the most effective measure first.");

  // A prompt is not text: it goes as soon as its section is written, and is never saved.
  await page.getByLabel("Title").fill("Open redirect");
  await editor.locator(".cm-line", { hasText: "What is wrong and where" }).click();
  await page.keyboard.type("The next parameter is not validated.");
  await expect(editor).not.toContainText("What is wrong and where");
  await expect(article).toContainText("Needs remediation and a CVSS score");
  await editor.locator(".cm-line", { hasText: "How to fix it" }).click();
  await page.keyboard.type("Allow only relative paths.");
  await page.getByLabel("CVSS vector or score").fill("6.1");
  await expect(article).toContainText("Ready for the report");
});

test("severity follows the CVSS score: 5.3 is Medium", async ({ page }) => {
  await newProject(page);
  await blankFinding(page, "Verbose error messages");
  const severity = page.locator("dd").first();
  await expect(severity).toContainText("set by you");

  const cvss = page.getByLabel("CVSS vector or score");
  await cvss.fill("CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N");
  await expect(page.getByTitle("CVSS 3.1")).toHaveText("5.3");
  await expect(severity).toContainText("Medium");
  await expect(severity).toContainText("from the CVSS score");

  // A bare score from another tool is rated the same way.
  await cvss.fill("9.1");
  await expect(severity).toContainText("Critical");
  await cvss.fill("not a vector");
  await expect(page.getByText("Not a valid vector or score")).toBeVisible();
});

test("rating a scored finding differently needs a reason", async ({ page }) => {
  await newProject(page);
  await page.getByRole("main").getByRole("button", { name: "Browse the library" }).click();
  await page.getByLabel("Search the library").fill("IDOR");
  await page.getByRole("dialog").getByRole("button", { name: "Add finding" }).click();
  const severity = page.locator("dd").first();
  await expect(severity).toContainText("Medium");

  // The menu is the five ratings, each a dot and a name, with the current one marked.
  await page.getByRole("button", { name: "Severity: Medium" }).click();
  await expect(page.getByRole("menuitemradio")).toHaveText([
    "Critical",
    "High",
    "Medium",
    "Low",
    "Info",
  ]);
  await expect(page.getByRole("menuitemradio", { name: "Medium" })).toBeChecked();
  await page.getByRole("menuitemradio", { name: "High" }).click();
  const dialog = page.getByRole("dialog");
  const save = dialog.getByRole("button", { name: "Rate High" });
  await expect(save).toBeDisabled();
  await dialog.getByLabel("Reason").fill("Invoices include full card holder addresses.");
  await save.click();

  await expect(severity).toContainText("High");
  await expect(severity).toContainText("adjusted from Medium");
  await expect(page.getByText("Why High:")).toBeVisible();

  await page.getByRole("button", { name: "Use CVSS" }).click();
  await expect(severity).toContainText("from the CVSS score");
});

test("typing a code fence closes it, so the text after stays prose", async ({ page }) => {
  await newProject(page);
  await blankFinding(page, "Fences");
  const editor = page.locator("article .cm-content");
  await editor.locator(".cm-line").nth(2).click();
  await page.keyboard.type("```");
  // The closing fence appears at once: the headings below are still headings.
  await expect(editor.locator(".cm-lp-h2", { hasText: "Impact" })).toBeVisible();
  await page.keyboard.press("Enter");
  await page.keyboard.type("echo hi");
  await page.keyboard.press("Enter");
  await page.keyboard.type("```");
  await page.keyboard.press("Enter");
  await page.keyboard.type("After the block.");

  await expect(editor.locator(".cm-lp-codeline")).toHaveCount(3);
  await expect(
    editor.locator(".cm-line:not(.cm-lp-codeline)", { hasText: "After the block." }),
  ).toBeVisible();
});

test("only severity and status are fixed: every other property can leave the finding", async ({
  page,
}) => {
  await newProject(page);
  await blankFinding(page, "Open redirect");
  const article = page.locator("article");
  // CVSS, endpoint, host and CWE are there to fill from the start.
  await page.getByLabel("Endpoint URL").fill("https://app.example.com/login?next=");
  await page.getByRole("button", { name: "HTTP methods" }).click();
  await page.getByRole("option", { name: "GET" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "HTTP methods" })).toHaveText("GET");
  // Empty fields show a real value as their example, not an instruction.
  await expect(page.getByLabel("Host", { exact: true })).toHaveAttribute(
    "placeholder",
    "app.example.com",
  );
  await expect(page.getByLabel("CWE", { exact: true })).toHaveAttribute("placeholder", "CWE-79");
  await expect(page.getByLabel("CVSS vector or score")).toHaveAttribute(
    "placeholder",
    "CVSS:3.1/AV:N/AC:L/… or 9.8",
  );
  await expect(page.getByRole("button", { name: "Remove Severity" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Remove Status" })).toHaveCount(0);

  // A rated finding keeps its severity when its CVSS score goes.
  await page
    .getByLabel("CVSS vector or score")
    .fill("CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N");
  await expect(page.getByRole("button", { name: "Severity: Medium" })).toBeVisible();
  await expect(article).toContainText("from the CVSS score");
  for (const name of ["CVSS", "Endpoint", "Host", "CWE"]) {
    await page.getByRole("button", { name: `Remove ${name}` }).click();
  }
  await expect(page.getByLabel("CVSS vector or score")).toHaveCount(0);
  await expect(page.getByLabel("Endpoint URL")).toHaveCount(0);
  await expect(page.getByLabel("Host", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("CWE", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Severity: Medium" })).toBeVisible();
  await expect(article).toContainText("set by you");
  // Without a CVSS row, the finding no longer asks for a score.
  await expect(article).not.toContainText("a CVSS score");

  // Removed stays removed.
  await page.reload();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Open redirect");
  await expect(page.getByLabel("CVSS vector or score")).toHaveCount(0);
  await expect(page.getByLabel("Endpoint URL")).toHaveCount(0);

  // Every property, the four above included, comes back from the picker.
  await page.getByRole("button", { name: "Add property" }).click();
  await expect(page.getByRole("menuitem")).toHaveText([
    "CVSSCVSS:3.1/AV:N/…",
    "EndpointGET /api/invoices/{id}",
    "Parameterinvoice_id",
    "Hostapp.example.com",
    "Port443",
    "Affectedapi.example.com",
    "CWECWE-79",
    "CVECVE-2021-44228",
  ]);
  await page.getByRole("menuitem", { name: /Parameter/ }).click();
  await expect(page.getByLabel("Parameter", { exact: true })).toBeFocused();
  await page.keyboard.type("next");
  await page.getByRole("button", { name: "Remove Parameter" }).click();
  await expect(page.getByLabel("Parameter", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Add property" }).click();
  await page.getByRole("menuitem", { name: /CVSS/ }).click();
  await expect(page.getByLabel("CVSS vector or score")).toBeFocused();
});

test("the CVSS calculator builds the vector, and the severity follows", async ({ page }) => {
  await newProject(page);
  await blankFinding(page, "Unauthenticated admin API");
  await page.getByRole("button", { name: "Calculate" }).click();
  const dialog = page.getByRole("dialog");
  for (const metric of ["Confidentiality", "Integrity", "Availability"]) {
    await dialog
      .getByRole("group", { name: new RegExp(metric) })
      .getByText("High")
      .click();
  }
  await expect(dialog).toContainText("9.8");
  await dialog.getByRole("button", { name: "Use this score" }).click();
  await expect(page.getByLabel("CVSS vector or score")).toHaveValue(
    "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H",
  );
  await expect(page.locator("dd").first()).toContainText("Critical");
});

test("typing / opens a menu of blocks, filtered as you type", async ({ page }) => {
  await newProject(page);
  await blankFinding(page, "Slash menu");
  const editor = page.locator("article .cm-content");
  await editor.locator(".cm-line").nth(2).click();
  await page.keyboard.type("/");
  const menu = page.locator(".cm-tooltip-autocomplete");
  // The formatting entries lead without a heading; the later groups keep theirs.
  await expect(menu.getByRole("option", { name: /Heading 1/ })).toBeVisible();
  await expect(menu).not.toContainText("Basic formatting");
  await expect(menu).toContainText("Code blocks");
  await page.keyboard.type("tab");
  await expect(menu.getByRole("option")).toHaveCount(1);
  await expect(menu.getByRole("option", { name: /Table/ })).toBeVisible();
});

test("/table is a table at once, filled in cell by cell with no Markdown in sight", async ({
  page,
}) => {
  await newProject(page);
  await blankFinding(page, "Tables");
  const editor = page.locator("article .cm-content");
  await editor.locator(".cm-line").nth(2).click();
  await slash(page, "table");

  // The grid is there without moving the cursor away, and the caret is in its first cell.
  const table = editor.locator(".cm-lp-table table");
  await expect(table).toBeVisible();
  await expect(page.getByLabel("Column 1 heading")).toBeFocused();
  await expect(editor).not.toContainText("|");

  await page.keyboard.type("Target");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Notes");
  await page.keyboard.press("Tab");
  await page.keyboard.type("app.example.com");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Production");
  // Tab in the last cell starts a new row.
  await page.keyboard.press("Tab");
  await page.keyboard.type("api.example.com");
  await expect(page.getByLabel("Row 2, column 1")).toBeFocused();
  await expect(table.locator("tr")).toHaveCount(3);
  await expect(editor).not.toContainText("|");

  // Undo works from inside a cell, and Escape goes back to the text below.
  await page.keyboard.press("Control+z");
  await expect(page.getByLabel("Row 2, column 1")).toHaveText("api.example.co");
  await page.keyboard.press("Control+Shift+z");
  await page.keyboard.press("Escape");
  await page.keyboard.type("Out of scope: third-party services.");
  await expect(table.locator("tr")).toHaveCount(3);
  await expect(
    editor.locator(".cm-line", { hasText: "Out of scope: third-party services." }),
  ).toBeVisible();

  await page.getByLabel("Row 2, column 2").click();
  await page.getByRole("button", { name: "Add column" }).click();
  await page.keyboard.type("Owner");
  await expect(table.locator("th")).toHaveText(["Target", "Notes", "Owner"]);
  await page.getByLabel("Row 2, column 1").click();
  await page.getByRole("button", { name: "Delete row" }).click();
  await expect(table.locator("tr")).toHaveCount(2);

  // What is saved is an ordinary Markdown table, and it comes back the same after a reload.
  await expect
    .poll(() => storedBodies(page))
    .toContain(
      "| Target | Notes | Owner |\n| --- | --- | --- |\n| app.example.com | Production |  |\n\n",
    );
  await page.reload();
  const saved = page.locator("article .cm-lp-table table");
  await expect(saved.locator("th")).toHaveText(["Target", "Notes", "Owner"]);
  await expect(saved.locator("td")).toHaveText(["app.example.com", "Production", ""]);
});

test("a table cell shows its Markdown as the text around it does, and the PDF prints it", async ({
  page,
}) => {
  await newProject(page);
  await blankFinding(page, "Tables with code");
  const editor = page.locator("article .cm-content");
  await editor.locator(".cm-line", { hasText: "What is wrong and where" }).click();
  await slash(page, "table");
  for (const text of [
    "Request",
    "Note",
    "`GET /api/users/{id}`",
    "**Any** [user](https://example.com)",
    "`a|b`",
    "*any* ~~one~~",
  ]) {
    await page.keyboard.type(text);
    await page.keyboard.press("Tab");
  }
  await page.keyboard.press("Escape");

  // Away from the caret a cell reads as rendered Markdown: code, bold, a link, no marks.
  const code = page.getByLabel("Row 1, column 1");
  // Read as shown: the marks are still in the cell, hidden.
  const shown = { useInnerText: true };
  await expect(code.locator(".cm-lp-code")).toHaveText("GET /api/users/{id}", shown);
  await expect(code).toHaveJSProperty("innerText", "GET /api/users/{id}");
  const note = page.getByLabel("Row 1, column 2");
  await expect(note.locator(".cm-lp-strong")).toHaveText("Any", shown);
  await expect(note.locator(".cm-lp-link")).toHaveText("user", shown);
  await expect(note).toHaveJSProperty("innerText", "Any user");
  await expect(page.getByLabel("Row 2, column 1").locator(".cm-lp-code")).toHaveText("a|b", shown);
  await expect(page.getByLabel("Row 2, column 2").locator(".cm-lp-em")).toHaveText("any", shown);

  // The cell with the caret shows its Markdown, to be edited exactly.
  await code.click();
  await expect(code).toHaveJSProperty("innerText", "`GET /api/users/{id}`");
  await page.keyboard.press("End");
  await page.keyboard.type(" `200`");
  await page.keyboard.press("Escape");
  await expect(code.locator(".cm-lp-code")).toHaveText(["GET /api/users/{id}", "200"], shown);

  // Underneath it is GFM: the pipe in code is escaped, so the table keeps two columns.
  await expect
    .poll(() => storedBodies(page))
    .toContain(
      "| `GET /api/users/{id}` `200` | **Any** [user](https://example.com) |\n| `a\\|b` | *any* ~~one~~ |",
    );

  const path = await downloadPdf(page);
  const { text } = await pdfText(path);
  expect(text).toContain("GET /api/users/{id}");
  expect(text).toContain("a|b");
  expect(text).not.toContain("`");
  expect(text).not.toContain("a\\|b");
  // Code in a cell is sized from the cell's text, a little smaller since mono runs wide.
  const runs = await pdfRuns(path);
  const cell = runs.find((r) => r.text.includes("/api/users/{id}"));
  const cellText = runs.find((r) => r.text.includes("Any"));
  expect(cell?.size).toBeLessThan(cellText?.size ?? 0);
});

test("an endpoint lists every method that reaches it, and the PDF prints them all", async ({
  page,
}) => {
  await newProject(page);
  await blankFinding(page, "Missing authorisation on the user API");
  await page.getByLabel("Endpoint URL").fill("/api/v1/users/{id}");
  const trigger = page.getByRole("button", { name: "HTTP methods" });
  await expect(trigger).toHaveText("Method");

  // The list stays open while picking, and ticks each method picked.
  await trigger.click();
  const list = page.getByRole("listbox");
  await expect(list).toHaveAttribute("aria-multiselectable", "true");
  await list.getByRole("option", { name: "DELETE" }).click();
  await list.getByRole("option", { name: "GET" }).click();
  await expect(list.getByRole("option", { name: "GET" })).toHaveAttribute("aria-selected", "true");
  // And by keyboard: Space ticks the highlighted method.
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press(" ");
  await expect(list.getByRole("option", { name: "PUT" })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Escape");
  await expect(list).toHaveCount(0);
  await expect(trigger).toBeFocused();
  // Shown in the usual order, whatever the order they were picked in.
  await expect(trigger).toHaveText("GET · PUT · DELETE");

  // Unticking one takes it away; they stay after a reload.
  await trigger.click();
  await page.getByRole("option", { name: "PUT" }).click();
  await page.keyboard.press("Escape");
  await expect(trigger).toHaveText("GET · DELETE");
  await page.reload();
  await expect(page.getByRole("button", { name: "HTTP methods" })).toHaveText("GET · DELETE");
  await page.getByRole("button", { name: "HTTP methods" }).click();
  await page.getByRole("option", { name: "PATCH" }).click();
  await page.keyboard.press("Escape");

  const { text } = await pdfText(await downloadPdf(page));
  expect(text).toContain("GET · PATCH · DELETE /api/v1/users/{id}");
});

test("an edit made just before the page reloads is kept", async ({ page }) => {
  await newProject(page);
  await blankFinding(page, "First title");
  await expect.poll(() => storedTitles(page)).toContain("First title");
  // Well inside the moment the app waits before it saves.
  await page.getByLabel("Title").fill("Renamed just before reloading");
  await page.reload();
  await expect(page.getByLabel("Title")).toHaveValue("Renamed just before reloading");
});

test("each heading level prints smaller than the one above it", async ({ page }) => {
  await newProject(page);
  await blankFinding(page, "Heading levels");
  const editor = page.locator("article .cm-content");
  await editor.locator(".cm-line", { hasText: "What is wrong and where" }).click();
  for (const [mark, name] of [
    ["#", "Level one"],
    ["###", "Level three"],
    ["####", "Level four"],
    ["#####", "Level five"],
  ] as const) {
    await page.keyboard.type(`${mark} ${name}`);
    await page.keyboard.press("Enter");
    await page.keyboard.type(`Text under ${name.toLowerCase()}.`);
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
  }

  const runs = await pdfRuns(await downloadPdf(page));
  // The largest run of a text: a finding's title is in the contents and the overview too.
  // A letter-spaced label reads back with a space between its letters.
  const bare = (text: string) => text.replace(/\s/g, "").toLowerCase();
  const size = (text: string) => {
    const found = runs.filter((r) => bare(r.text) === bare(text));
    expect(found.length, `"${text}" in the PDF`).toBeGreaterThan(0);
    return Math.max(...found.map((r) => r.size));
  };
  // The finding's title, its section, then each level a write-up can use, and the body.
  const sizes = [
    size("Heading levels"),
    size("Description"),
    size("Level one"),
    size("Level three"),
    size("Level four"),
    size("Level five"),
  ];
  for (let i = 1; i < sizes.length; i++) {
    expect(sizes[i], `step ${i} of ${sizes.join(" > ")}`).toBeLessThan(sizes[i - 1] ?? 0);
  }
  // The deepest headings are labels, smaller than the text they head.
  expect(size("Level five")).toBeLessThan(size("Text under level five."));
  expect(size("Level four")).toBe(size("Text under level four."));
});

test("a code block names its language and lets you change it", async ({ page }) => {
  await newProject(page);
  await blankFinding(page, "Code blocks");
  const editor = page.locator("article .cm-content");
  await editor.locator(".cm-line").nth(2).click();
  await slash(page, "python");
  await page.keyboard.type("print(1)");
  await expect(page.getByRole("button", { name: "Code language: Python" })).toBeVisible();

  await page.getByRole("button", { name: "Code language: Python" }).click();
  await expect(page.getByRole("option", { name: "Python" })).toBeVisible();
  await page.getByLabel("Search languages").fill("bas");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Code language: Bash" })).toBeVisible();

  // Away from the block the fences are hidden and the name stays on it.
  await page.getByLabel("Title", { exact: true }).click();
  await expect(editor).not.toContainText("```");
  await expect(editor.locator(".cm-lp-open")).toContainText("Bash");

  // A block typed by hand without a language is plain text until one is picked.
  await editor.locator(".cm-line", { hasText: /^1\./ }).click();
  await page.keyboard.press("End");
  await page.keyboard.type(" Run it:");
  await page.keyboard.press("Enter");
  await page.keyboard.type("```");
  await page.getByRole("button", { name: "Code language: Plain text" }).click();
  await page.getByRole("option", { name: "JSON" }).click();
  await expect(page.getByRole("button", { name: "Code language: JSON" })).toBeVisible();
});

test("Ctrl+K opens search, in the editor too, where the link shortcut moved aside", async ({
  page,
}) => {
  await newProject(page);
  await blankFinding(page, "Shortcuts");
  await expect(page.getByRole("button", { name: /^Search/ })).toContainText("K");
  const editor = page.locator("article .cm-content");
  await editor.locator(".cm-line").nth(2).click();
  await page.keyboard.type("See the advisory");

  await page.keyboard.press("Control+k");
  const search = page.getByLabel("Search findings and commands");
  await expect(search).toBeFocused();
  await search.fill("short");
  await expect(page.getByRole("dialog").getByRole("button", { name: /Shortcuts/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(search).toHaveCount(0);
  // Ctrl+K left the text alone; Ctrl+Shift+K is the link now.
  await expect(editor).not.toContainText("](");
  await page.keyboard.press("Control+Shift+k");
  await expect(editor).toContainText("[link text](https://)");
});

test("search lists what the query names, best match first, and forgives a slip", async ({
  page,
}) => {
  await newProject(page);
  for (const title of [
    "Unauthenticated Bull Board Queue Dashboard Exposure",
    "X-Forwarded-Host reflected in canonical/hreflang Link headers",
    "Server-Side Request Forgery (SSRF) via createPlaylist",
  ]) {
    await blankFinding(page, title);
  }
  await page.keyboard.press("Control+k");
  const search = page.getByLabel("Search findings and commands");
  const results = page.getByRole("list", { name: "Results" }).getByRole("button");

  // Its letters are in "dashboard exposure F-02" too, but only the SSRF finding names it.
  await search.fill("ssrf");
  await expect(results).toHaveCount(1);
  await expect(results).toContainText(["Server-Side Request Forgery"]);

  await search.fill("xfh");
  await expect(results).toContainText(["X-Forwarded-Host"]);
  await expect(results).toHaveCount(1);

  await search.fill("forgrey");
  await expect(results).toContainText(["Server-Side Request Forgery"]);

  // The best match is first, and Enter opens it.
  await search.fill("board");
  await expect(results.first()).toContainText("Bull Board");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Title")).toHaveValue(/Bull Board/);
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
    nav.getByRole("link", { name: "F-01 Insecure direct object reference" }),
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

test("a project card stacks a page per finding behind its cover, and they follow the pointer", async ({
  page,
}) => {
  await newProject(page);
  for (const name of ["IDOR", "SQL injection"]) {
    await page.getByRole("button", { name: "Add finding" }).click();
    await page.getByRole("menuitem", { name: /From library/ }).click();
    await page.getByLabel("Search the library").fill(name);
    await page.getByRole("dialog").getByRole("button", { name: "Add finding" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  await page.locator("#project-nav").getByRole("link", { name: "Projects" }).click();

  const card = page.getByRole("listitem").filter({ hasText: "External web application test" });
  await expect(card).toContainText("2 findings");
  await expect(card.locator(".stack-page")).toHaveCount(2);
  await expect(card.locator(".pixel-corner")).toHaveAttribute("data-corner", "br");
  // The severity mix is a chip per severity found.
  await expect(card.getByRole("list").getByRole("listitem")).toHaveText(["1Critical", "1Medium"]);

  // Hovering fans the pages out, and the far one travels with the pointer.
  const far = card.locator(".stack-page").first();
  // Read once its transitions are over: a position taken mid-flight falls short.
  const left = async () => {
    await far.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    return (await far.boundingBox())?.x ?? 0;
  };
  const rest = await left();
  await card.hover({ position: { x: 340, y: 40 } });
  await expect.poll(left).toBeGreaterThan(rest + 4);
  const fanned = await left();
  await card.hover({ position: { x: 20, y: 40 } });
  await expect.poll(left).toBeLessThan(fanned - 4);
});

test("a project can be renamed and duplicated from the projects page", async ({ page }) => {
  await newProject(page);
  await page.goto("/#/projects");
  await page.getByRole("button", { name: "Actions for External web application test" }).click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  await page.getByLabel("Project name").fill("Retest, Q3");
  await page.getByRole("button", { name: "Rename", exact: true }).click();
  await expect(page.getByRole("link", { name: "Retest, Q3", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Actions for Retest, Q3" }).click();
  await page.getByRole("menuitem", { name: "Duplicate" }).click();
  await expect(page.getByRole("link", { name: "Retest, Q3 (copy)", exact: true })).toBeVisible();
});

test("the PDF is a clean report: no Markdown, no watermark", async ({ page }) => {
  await newProject(page);
  await setClient(page, "Northwind Traders");
  await page.locator("#project-nav").getByRole("button", { name: "Browse the library" }).click();
  await page.getByLabel("Search the library").fill("IDOR");
  await page.getByRole("dialog").getByRole("button", { name: "Add finding" }).click();

  // Write Markdown in the live editor, as a tester would.
  const editor = page.locator("article .cm-content");
  await editor.locator(".cm-line", { hasText: /^1\./ }).click();
  await page.keyboard.press("End");
  await page.keyboard.type("Sign in as **alice** and open `/api/invoices/1001`.");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Change the id to `1002`.");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.type("```http");
  await page.keyboard.press("Enter");
  await page.keyboard.type("GET /api/invoices/1002 HTTP/1.1");
  await page.keyboard.press("Enter");
  await page.keyboard.type("```");

  await page.getByLabel("Endpoint URL").fill("https://app.example.com/api/invoices/{id}");

  // The summary is the report's own text: it is written under Report details.
  await page.locator("#project-nav").getByRole("link", { name: "Report details" }).click();
  await page.locator(".cm-line", { hasText: "What was tested, how it held up" }).click();
  await page.keyboard.type("Three findings need attention before the next release.");

  await page.getByRole("link", { name: "PDF", exact: true }).click();
  await page.getByLabel("Prepared by").fill("Kestrel Security");
  await expect(page.getByText("Ready", { exact: true })).toBeVisible();
  await expect(page.locator('iframe[title="Report preview"]')).toBeVisible({ timeout: 30_000 });

  // Without a PDF viewer the preview itself arrives as a download each time it
  // is rebuilt; the one wanted is the file the button names.
  const download = page.waitForEvent("download", (d) =>
    d.suggestedFilename().endsWith("-test.pdf"),
  );
  await page.getByRole("button", { name: "Download PDF" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("Northwind-Traders-External-web-application-test.pdf");
  const { text, info } = await pdfText(await file.path());

  expect(text).toContain("Insecure direct object reference");
  expect(text).toContain("Sign in as");
  expect(text).toContain("/api/invoices/1001");
  expect(text).toContain("GET /api/invoices/1002");
  expect(text).toContain("https://app.example.com/api/invoices/{id}");
  expect(text).toContain("Kestrel Security");
  expect(text).toContain("Three findings need attention before the next release.");
  for (const markup of ["**", "```", "## ", "asset:", "](http"]) {
    expect(text, `raw Markdown "${markup}" in the PDF`).not.toContain(markup);
  }
  // The document properties carry the author's name, not the tool's.
  expect(info.Producer).toBe("Kestrel Security");
  expect(info.Creator).toBe("Kestrel Security");
  expect(JSON.stringify(info)).not.toMatch(/react-pdf|debrief|findingsmith/i);
});

test.describe("on a computer set to dark mode", () => {
  test.use({ colorScheme: "dark" });

  test("the tab icon and browser bar follow the theme picked in the app", async ({ page }) => {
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
    // The hero's colour field in each theme: sky blue, and a lighter step of it for dark.
    const sky = "rgb(41, 163, 255)";
    const darkSky = "rgb(94, 171, 238)";

    const fetched = new Set<string>();
    page.on("requestfinished", (request) => {
      if (/favicon/.test(request.url())) fetched.add(new URL(request.url()).pathname);
    });

    await page.goto("/");
    // The app opens light whatever the computer says, and so does its icon.
    await expect.poll(chrome).toEqual({ tiles: [sky, sky], bar: "#f8f8fa" });

    // Every icon is read once, so a switch draws one already in memory: asking
    // the server again took about a second on the live site.
    await expect.poll(() => fetched.size).toBe(4);
    let asked = 0;
    page.on("request", (request) => {
      if (/favicon/.test(request.url())) asked++;
    });
    await page.getByRole("button", { name: "Switch to dark theme" }).first().click();
    await expect.poll(chrome).toEqual({ tiles: [darkSky, darkSky], bar: "#0c0c10" });
    await page.getByRole("button", { name: "Switch to light theme" }).first().click();
    await expect.poll(chrome).toEqual({ tiles: [sky, sky], bar: "#f8f8fa" });
    expect(asked).toBe(0);

    await page.getByRole("button", { name: "Switch to dark theme" }).first().click();
    await expect.poll(chrome).toEqual({ tiles: [darkSky, darkSky], bar: "#0c0c10" });

    // The choice is kept, and the icon is right before the app has loaded.
    await page.reload();
    await expect.poll(chrome).toEqual({ tiles: [darkSky, darkSky], bar: "#0c0c10" });

    await page.getByRole("button", { name: "Switch to light theme" }).first().click();
    await expect.poll(chrome).toEqual({ tiles: [sky, sky], bar: "#f8f8fa" });
  });
});

/** Pastes as a browser does after copying from a web page: HTML, with plain text beside it. */
async function paste(page: Page, html: string, text: string) {
  await page.locator("article .cm-content").evaluate(
    (content, clip) => {
      const data = new DataTransfer();
      data.setData("text/html", clip.html);
      data.setData("text/plain", clip.text);
      content.dispatchEvent(
        new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }),
      );
    },
    { html, text },
  );
}

test("text copied from a web page keeps its code, bold, links and lists", async ({ page }) => {
  await newProject(page);
  await blankFinding(page, "Host header injection");
  const editor = page.locator("article .cm-content");
  await editor.locator(".cm-line", { hasText: "What is wrong and where" }).click();

  // As copied from a chat answer: the header names are inline code.
  await paste(
    page,
    "<p>The server takes the <code>X-Forwarded-Host</code> header provided by the user and blindly copies it into the <code>Link</code> response headers (used for SEO/hreflang). By sending a custom header, an attacker can make the website tell search engines that its official domain is a <strong>malicious site</strong>. (Additionally, 12 URLs in <code>sitemap.xml</code> are dead and return 404).</p>" +
      "<h2>Proof</h2>" +
      '<ul><li>See <a href="https://example.com/advisory">the advisory</a></li><li>Retested on <em>staging</em></li></ul>' +
      '<pre><code class="language-http">GET / HTTP/1.1\nX-Forwarded-Host: evil.example\n</code></pre>',
    "The server takes the X-Forwarded-Host header provided by the user and blindly copies it into the Link response headers (used for SEO/hreflang). By sending a custom header, an attacker can make the website tell search engines that its official domain is a malicious site. (Additionally, 12 URLs in sitemap.xml are dead and return 404).\nProof\nSee the advisory\nRetested on staging\nGET / HTTP/1.1\nX-Forwarded-Host: evil.example",
  );
  await expect
    .poll(() => storedBodies(page))
    .toContain(
      "The server takes the `X-Forwarded-Host` header provided by the user and blindly copies it into the `Link` response headers",
    );
  const body = await storedBodies(page);
  expect(body).toContain("a **malicious site**.");
  expect(body).toContain("12 URLs in `sitemap.xml` are dead");
  // A pasted heading sits under the section it lands in, not beside it.
  expect(body).toContain("### Proof");
  expect(body).toContain("- See [the advisory](https://example.com/advisory)");
  expect(body).toContain("- Retested on _staging_");
  expect(body).toContain("```http\nGET / HTTP/1.1\nX-Forwarded-Host: evil.example\n```");
  // The editor shows it formatted, not as source.
  await expect(
    editor.locator(".cm-line", { hasText: "header provided by the user" }),
  ).not.toContainText("`");

  // Plain text from a page stays as it was: nothing is escaped.
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await paste(
    page,
    "<p>Run SELECT * FROM users_1 [as admin]</p>",
    "Run SELECT * FROM users_1 [as admin]",
  );
  await expect.poll(() => storedBodies(page)).toContain("Run SELECT * FROM users_1 [as admin]");

  // In a code block, a paste is the text as copied.
  await page.keyboard.press("Enter");
  await slash(page, "code");
  await paste(page, "<p>Use <code>curl</code> <b>now</b></p>", "Use curl now");
  await expect.poll(() => storedBodies(page)).toContain("Use curl now");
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
