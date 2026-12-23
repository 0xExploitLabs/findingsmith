import { once } from "node:events";
import { readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Page, TestInfo } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { downloadPdf, newProject, openPreview, pdfText } from "./helpers";

/** A project file as its maker can write it: with anything in any field. */
interface ProjectFile {
  project: Record<string, unknown>;
  findings: Record<string, unknown>[];
  assets: unknown[];
}

/** A project file that somebody else made: `change` is what is wrong with it. */
async function fileWith(info: TestInfo, change: (file: ProjectFile) => void) {
  const file = JSON.parse(
    await readFile("tests/fixtures/legacy-project.findingsmith.json", "utf8"),
  );
  change(file);
  const path = info.outputPath("shared.findingsmith.json");
  await writeFile(path, JSON.stringify(file));
  return path;
}

async function bringIn(page: Page, path: string) {
  await page.goto("/#/projects");
  await expect(page.getByRole("heading", { name: "Projects", exact: true })).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles(path);
}

test("a project file with wrong fields opens, and every other project stays in reach", async ({
  page,
}, info) => {
  await newProject(page);
  const path = await fileWith(info, (file) => {
    file.project.name = { a: 1 };
    file.project.client = { a: 1 };
    file.project.idPrefix = 5;
    Object.assign(file.findings[0] ?? {}, { cvss: 5, title: ["x"] });
    Object.assign(file.findings[1] ?? {}, { status: { a: 1 }, override: "High" });
  });
  await bringIn(page, path);
  await expect(page.locator("#project-nav")).toBeVisible();
  await page.goto("/#/projects");
  await page.reload();
  await expect(
    page.getByRole("link", { name: "External web application test", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Untitled project", exact: true })).toBeVisible();
});

test("a project file with a script or an address for an image is refused, and asks nothing of anybody", async ({
  page,
}, info) => {
  const asked: (string | undefined)[] = [];
  const stranger = createServer((req, res) => {
    asked.push(req.url);
    res.end();
  }).listen(0, "127.0.0.1");
  await once(stranger, "listening");
  const at = `http://127.0.0.1:${(stranger.address() as AddressInfo).port}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg"><script>fetch("${at}/script")</script></svg>`;
  for (const data of [
    `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`,
    `${at}/beacon.png`,
  ]) {
    const path = await fileWith(info, (file) => {
      const id = "11111111-1111-4111-8111-111111111111";
      file.assets = [{ id, name: "shot", type: "image/svg+xml", width: 1, height: 1, data }];
    });
    await bringIn(page, path);
    await expect(page.getByText("not a PNG or a JPEG")).toBeVisible();
    await expect(page.getByRole("heading", { name: "No projects yet" })).toBeVisible();
    await page.reload();
  }
  expect(asked).toEqual([]);
  stranger.close();
});

test("an image on another website is not loaded, and the finding says so", async ({
  page,
}, info) => {
  // Whoever has the image would learn who opened the report, when and from where.
  const asked: string[] = [];
  await page.context().route("https://images.example/**", (route) => {
    asked.push(route.request().url());
    return route.abort();
  });
  const path = await fileWith(info, (file) => {
    const [first] = file.findings;
    if (first)
      first.body = "## Description\n\n![Login](https://images.example/login.png)\n\nThe end.";
  });
  await bringIn(page, path);
  await page
    .locator("#project-nav")
    .getByRole("link", { name: /^F-001/ })
    .click();
  await expect(page.getByText("The end.")).toBeVisible();
  await expect(
    page.getByText("This image is not in the report, so it is not loaded."),
  ).toBeVisible();
  // The page may not load one either way, whatever puts it there.
  const blocked = await page.evaluate(async () => {
    const stopped = new Promise((resolve) =>
      document.addEventListener("securitypolicyviolation", (e) => resolve(e.effectiveDirective)),
    );
    const img = new Image();
    const failed = new Promise((resolve) => {
      img.onerror = () => setTimeout(() => resolve("not stopped by the policy"), 500);
    });
    img.src = "https://images.example/other.png";
    return Promise.race([stopped, failed]);
  });
  expect(blocked).toBe("img-src");
  expect(asked).toEqual([]);
});

test("the PDF prints payloads and references as they were written, and links only to the web", async ({
  page,
}, info) => {
  const path = await fileWith(info, (file) => {
    file.findings.length = 1;
    const body = [
      "## Description",
      "",
      "The host runs [OpenSSL 1.0.1][ssl] and is affected. The payload <img src=x onerror=alert(1)> fires.",
      "",
      "Open [the proof](javascript:alert(1)) or [the share](file:///etc/passwd).",
      "",
      "## References",
      "",
      "[ssl]: https://example.com/advisory",
      "",
      "[//]: # (PRIVATE one)",
      "",
      "[comment]: <> (PRIVATE two)",
      "",
      "[//]: https://example.com/private (PRIVATE three)",
    ].join("\n");
    Object.assign(file.findings[0] ?? {}, { body });
  });
  await bringIn(page, path);
  await openPreview(page);
  const file = await downloadPdf(page);
  const { text } = await pdfText(file);
  const words = text.replace(/\s+/g, " ");
  expect(words).toContain("OpenSSL 1.0.1 and is affected");
  expect(words).toContain("<img src=x onerror=alert(1)>");
  expect(words).toContain("the proof (javascript:alert(1))");
  expect(words).toContain("https://example.com/advisory");
  // The usual ways to write a note that is not to be printed.
  expect(words).not.toMatch(/private/i);
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const pdf = await getDocument({ data: new Uint8Array(await readFile(file)) }).promise;
  const targets: string[] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    for (const note of await (await pdf.getPage(n)).getAnnotations()) {
      if (note.unsafeUrl) targets.push(note.unsafeUrl);
    }
  }
  expect(targets).toContain("https://example.com/advisory");
  expect(targets.filter((t) => !/^(https?|mailto):/.test(t))).toEqual([]);
});

test("the site cannot be shown inside another, and the app runs within its own policy", async ({
  page,
  baseURL,
}) => {
  const refused: string[] = [];
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) =>
      console.error(`refused: ${e.effectiveDirective} ${e.blockedURI}`),
    );
  });
  page.on("console", (m) => m.text().startsWith("refused:") && refused.push(m.text()));
  const answer = await page.goto("/");
  expect(answer?.headers()).toMatchObject({
    "x-content-type-options": "nosniff",
    "x-frame-options": "SAMEORIGIN",
  });
  // The landing page with its demo, a report, its preview and its PDF.
  await expect(page.locator('iframe[title^="Live demo"]')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Take over" })).toBeVisible({ timeout: 15_000 });
  await newProject(page);
  await openPreview(page);
  await downloadPdf(page);
  for (const address of ["/faq", "/no-such-page"]) await page.goto(address);
  expect(refused).toEqual([]);

  const other = createServer((_req, res) => {
    res.setHeader("content-type", "text/html");
    res.end(`<iframe src="${baseURL}/"></iframe>`);
  }).listen(0, "127.0.0.1");
  await once(other, "listening");
  await page.goto(`http://127.0.0.1:${(other.address() as AddressInfo).port}`);
  await expect(page.frameLocator("iframe").getByText("Findingsmith")).toHaveCount(0);
  other.close();
});
