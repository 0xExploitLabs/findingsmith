import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { downloadPdf, newProject, openPreview, pdfText, setClient } from "./helpers";

const LEGACY = fileURLToPath(
  new URL("../fixtures/legacy-project.findingsmith.json", import.meta.url),
);

test("the PDF is a clean report: no Markdown, no watermark", async ({ page }) => {
  await newProject(page);
  await setClient(page, "Northwind Traders");
  await page.locator("#project-nav").getByRole("button", { name: "From the library" }).click();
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

  await page.getByLabel("Affected asset 1").fill("https://app.example.com/api/invoices/{id}");

  // The summary is the report's own text: it is written under Report details.
  await page.locator("#project-nav").getByRole("link", { name: "Report details" }).click();
  await page.locator(".cm-line", { hasText: "What was tested, how it held up" }).click();
  await page.keyboard.type("Three findings need attention before the next release.");

  await page.getByLabel("Prepared by", { exact: true }).fill("Kestrel Security");
  await openPreview(page);

  const download = page.waitForEvent("download");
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

/** A project file with this many findings, one of them with a long list of long URLs. */
async function largeProject(findings: number): Promise<string> {
  const file = JSON.parse(await readFile(LEGACY, "utf8"));
  const [first] = file.findings;
  file.project.client = "Northwind Traders";
  file.findings = Array.from({ length: findings }, (_, i) => ({
    ...first,
    id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    order: i,
    title: `Finding number ${i + 1}, with a title of some length`,
    cvss: i % 3 === 0 ? first.cvss : "5.3",
    // The old fields: the import makes them the affected assets.
    endpoint: "",
    host: "",
    port: "",
    parameter: "",
    methods: [],
    affected:
      i === 0
        ? Array.from(
            { length: 10 },
            (_, n) => `https://app.example.com/api/v2/customers/{id}/invoices/${n}/download`,
          ).join("\n")
        : "app.example.com",
  }));
  const path = test.info().outputPath("large.findingsmith.json");
  await writeFile(path, JSON.stringify(file));
  return path;
}

test("the PDF's tables, running heads and contents hold across its pages", async ({ page }) => {
  await page.goto("/#/projects");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Import project file" }).first().click();
  await (await chooser).setFiles(await largeProject(30));
  await expect(page.locator("#project-nav").getByRole("link", { name: /F-030/ })).toBeVisible();

  const path = await downloadPdf(page);
  const { pages, numPages } = await pdfText(path);
  const squeezed = pages.map((p) => p.replace(/\s/g, ""));

  // Every page but the cover names the client and report, and counts itself.
  expect(pages[0]).not.toMatch(/Page 1 of/);
  for (let i = 1; i < numPages; i++) {
    expect(pages[i], `page ${i + 1}`).toContain("Northwind Traders");
    expect(pages[i], `page ${i + 1}`).toContain(`Page ${i + 1} of ${numPages}`);
  }

  // The findings summary runs over two pages, its head repeated on both.
  const summary = squeezed
    .map((p, i) => (p.includes("IDFINDINGSEVERITYCVSS") ? i : -1))
    .filter((i) => i >= 0);
  expect(summary.length).toBeGreaterThanOrEqual(2);
  expect(squeezed[summary[1] ?? 0]).toMatch(/^.*IDFINDINGSEVERITYCVSSF-0\d\d/);

  // The contents list each finding with its severity, every line a link, the
  // page numbers set flush right.
  const doc = await getDocument({ data: new Uint8Array(await readFile(path)) }).promise;
  const contents = [3, 4].filter((n) => /Contents|F-030/.test(pages[n - 1] ?? ""));
  let links = 0;
  const rightEdges = new Set<number>();
  for (const n of contents) {
    const pdfPage = await doc.getPage(n);
    links += (await pdfPage.getAnnotations()).filter((a) => a.subtype === "Link").length;
    for (const item of (await pdfPage.getTextContent()).items) {
      if ("str" in item && /^\d+$/.test(item.str) && item.transform[4] > 300) {
        rightEdges.add(Math.round(item.transform[4] + item.width));
      }
    }
  }
  expect(squeezed.join("")).toMatch(/F-001Findingnumber1,withatitleofsomelength\.*CRITICAL\d/);
  expect(links).toBeGreaterThanOrEqual(30 + 4);
  expect(rightEdges.size).toBe(1);

  // A long URL wraps at its slashes, never inside a word: each line of the
  // list ends at a slash or at the end of the URL.
  const at = pages.findIndex((p) => p.includes("invoices/9/download")) + 1;
  const lines = (await (await doc.getPage(at)).getTextContent()).items
    .map((item) => ("str" in item ? item.str.trim() : ""))
    .filter((line) => /customers|invoices|download|api\/v2/.test(line));
  expect(lines.length).toBeGreaterThan(10);
  for (const line of lines) expect(line).toMatch(/(\/|download)$/);
});
