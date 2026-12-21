import { readFile } from "node:fs/promises";
import { expect, type Page } from "@playwright/test";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

export async function newProject(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).first().click();
  // A name, and the client if it is known.
  await expect(page.getByRole("dialog").getByRole("textbox")).toHaveCount(2);
  await page.getByLabel("Project name").fill("External web application test");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue(
    "External web application test",
  );
}

/** The client is set in the report details rail. */
export async function setClient(page: Page, client: string) {
  await page.locator("#project-nav").getByRole("link", { name: "Report details" }).click();
  await page.getByLabel("Client", { exact: true }).fill(client);
}

export async function pdfText(path: string) {
  const doc = await getDocument({ data: new Uint8Array(await readFile(path)) }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const content = await (await doc.getPage(i)).getTextContent();
    pages.push(content.items.map((item) => ("str" in item ? item.str : "")).join(" "));
  }
  const { info } = (await doc.getMetadata()) as { info: Record<string, string> };
  // Styled runs (syntax colours, bold) are separate items; join them as a reader sees them.
  const flat = pages.map((page) => page.replace(/\s+/g, " "));
  return { text: flat.join(" "), pages: flat, info, numPages: doc.numPages };
}

/** Every run of text in the PDF with the size it is set at, in reading order. */
export async function pdfRuns(path: string) {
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

/** Names the author, opens the preview and downloads the report. */
export async function downloadPdf(page: Page): Promise<string> {
  await page.locator("#project-nav").getByRole("link", { name: "Report details" }).click();
  await page.getByLabel("Prepared by", { exact: true }).fill("Kestrel Security");
  await openPreview(page);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF" }).click();
  return (await download).path();
}

/** Opens the preview and waits for its first page to be drawn. */
export async function openPreview(page: Page) {
  await page.locator("#project-nav").getByRole("link", { name: "Preview and export" }).click();
  await expect(page.getByRole("img", { name: /^Page 1 of \d+$/ })).toBeVisible({ timeout: 30_000 });
}

export async function blankFinding(page: Page, title: string) {
  const before = page.url();
  await page.getByRole("button", { name: "Add finding" }).click();
  await page.getByRole("menuitem", { name: /Blank finding/ }).click();
  // The page before has a title too, the project's or the last finding's: wait
  // until the new finding is the page, so the title is not typed into the old one.
  await expect(page).toHaveURL((url) => url.href !== before && /\/f\//.test(url.href));
  await expect(page.getByLabel("Title")).toHaveValue("");
  await page.getByLabel("Title").fill(title);
}

/** The Markdown of every finding, as IndexedDB holds it. */
export function storedBodies(page: Page): Promise<string> {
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
export function storedTitles(page: Page): Promise<string[]> {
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
export async function slash(page: Page, command: string) {
  await page.keyboard.type(`/${command}`);
  await page.keyboard.press("Enter");
}
