import { type APIRequestContext, expect, test } from "@playwright/test";
import { FAQ, LANDING_QUESTIONS } from "../../src/data/faq";
import { LIBRARY } from "../../src/data/library";

/*
 * The site's plain pages, as a reader that runs no script gets them: their
 * words, their heads, their links and the data search engines read.
 */

const SITE = "https://findingsmith.0xexploitlabs.org";
const PAGES = [
  {
    path: "/compare/",
    label: "Comparison",
    h1: "Pentest report tools compared",
    says: ["SysReptor", "Ghostwriter", "PwnDoc", "Dradis Community Edition", "A Word template"],
  },
  {
    path: "/library/",
    label: "Finding library",
    h1: "The finding library",
    says: LIBRARY.map((entry) => entry.title),
  },
  {
    path: "/cvss/",
    label: "CVSS scoring",
    h1: "CVSS in a pentest report",
    says: ["There is no 4.0 calculator.", "The calculator builds CVSS 3.1 vectors"],
  },
  {
    path: "/mcp/",
    label: "MCP server",
    h1: "An MCP server for pentest reports",
    says: [
      "create_project",
      "add_finding",
      "write_section",
      "npx --fetch-retries=0 -y @0xexploitlabs/findingsmith@latest mcp",
      "Read https://findingsmith.0xexploitlabs.org/agent-setup/prompt.md and follow its steps",
      "It never gives it your private notes.",
    ],
  },
  {
    path: "/faq/",
    label: "Questions",
    h1: "Questions and answers",
    says: FAQ.flatMap(({ questions }) => questions.flatMap((q) => [q.question, q.answer])),
  },
];

const source = async (request: APIRequestContext, path: string) => {
  const answer = await request.get(path);
  expect(answer.status(), path).toBe(200);
  return answer.text();
};

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  for (const { path, label, h1, says } of PAGES) {
    test(`${path} has its words, its data and one title, and loads no script`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(h1);
      await expect(page.locator("script[src]")).toHaveCount(0);
      const words = await page.getByRole("main").innerText();
      for (const text of says) expect(words).toContain(text);

      const trail = page.getByRole("navigation", { name: "Breadcrumb" });
      await expect(trail.locator("[aria-current=page]")).toHaveText(label);
      const data = (await page.locator('script[type="application/ld+json"]').allTextContents()).map(
        (json) => JSON.parse(json),
      );
      expect(data[0]).toMatchObject({
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { position: 1, name: "Findingsmith", item: `${SITE}/` },
          { position: 2, name: label, item: `${SITE}${path}` },
        ],
      });
      // The questions given to search engines are the ones on the page, word for word.
      const asked = data.slice(1).flatMap((block) => {
        expect(block["@type"]).toBe("FAQPage");
        return block.mainEntity;
      });
      expect(asked).toHaveLength(path === "/faq/" ? FAQ.flatMap((t) => t.questions).length : 0);
      for (const { name, acceptedAnswer } of asked) {
        expect(words).toContain(name);
        expect(words).toContain(acceptedAnswer.text);
      }
    });
  }

  test("the landing page asks the same questions and leads to every page", async ({ page }) => {
    await page.goto("/");
    const faq = page.locator("#faq");
    for (const { question, answer } of LANDING_QUESTIONS) {
      await expect(faq.getByText(question, { exact: true })).toBeVisible();
      await expect(faq.getByText(answer, { exact: true })).toBeAttached();
    }
    const footer = page.getByRole("contentinfo");
    for (const { path, label } of PAGES) {
      await expect(footer.getByRole("link", { name: label, exact: true })).toHaveAttribute(
        "href",
        path,
      );
    }
  });
});

test("every page has a head of its own, and the sitemap lists them all", async ({ request }) => {
  const paths = ["/", ...PAGES.map(({ path }) => path)];
  const heads = await Promise.all(
    paths.map(async (path) => {
      const html = await source(request, path);
      expect(html).toContain(`<link rel="canonical" href="${SITE}${path}"`);
      expect(html).not.toContain('content="noindex"');
      const title = /<title>(.*?)<\/title>/.exec(html)?.[1];
      const description = /<meta name="description" content="(.*?)"/.exec(html)?.[1];
      expect(title, path).toBeTruthy();
      expect(description, path).toBeTruthy();
      // Search engines cut a longer one, and its end is lost.
      expect(description?.length, `${path}: ${description}`).toBeLessThanOrEqual(160);
      expect(html).toContain(`<meta property="og:description" content="${description}"`);
      return { title, description };
    }),
  );
  expect(new Set(heads.map(({ title }) => title)).size).toBe(paths.length);
  expect(new Set(heads.map(({ description }) => description)).size).toBe(paths.length);
  const sitemap = await source(request, "/sitemap.xml");
  expect([...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(([, url]) => url)).toEqual(
    paths.map((path) => `${SITE}${path}`),
  );
});

test("every link within the site leads to a page, and to a part that is on it", async ({
  request,
}) => {
  const targets = new Set<string>();
  for (const { path } of PAGES) {
    for (const [, href = ""] of (await source(request, path)).matchAll(
      /<a [^>]*?href="([^"]+)"/g,
    )) {
      if (!/^(https?|mailto):/.test(href)) {
        const { pathname, hash } = new URL(href, `${SITE}${path}`);
        targets.add(pathname + hash);
      }
    }
  }
  for (const [, href = ""] of (await source(request, "/llms.txt")).matchAll(/\]\((.*?)\)/g)) {
    if (href.startsWith(`${SITE}/`)) targets.add(href.slice(SITE.length));
  }
  expect(targets.size).toBeGreaterThan(PAGES.length);
  for (const target of targets) {
    const [path = "", part] = target.split("#");
    const html = await source(request, path);
    // What follows "#/" is a place in the app, not a part of the page.
    if (part && !part.startsWith("/")) expect(html, target).toContain(`id="${part}"`);
  }
});

test("a page's link to a part of the landing page lands on it", async ({ page }) => {
  await page.goto("/compare/");
  await page.getByRole("banner").getByRole("link", { name: "Report", exact: true }).click();
  await expect(page.locator("#report")).toBeInViewport({ timeout: 15_000 });
  await page.goto("/compare/");
  await page.getByRole("banner").getByRole("link", { name: "Open the app" }).click();
  await expect(page.getByRole("main").getByRole("button", { name: "New project" })).toBeVisible();
});

test("on a phone no page scrolls sideways", async ({ page }) => {
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const { path } of PAGES) {
      await page.goto(path);
      const [content, room] = await page.evaluate(() => [
        document.documentElement.scrollWidth,
        document.documentElement.clientWidth,
      ]);
      expect(content, `${path} at ${width}`).toBe(room);
    }
  }
});
