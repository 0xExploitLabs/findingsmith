import { expect, type Locator, type Page, test } from "@playwright/test";
import { blankFinding, newProject, openPreview, setClient } from "./helpers";

/** Adds findings from the library by name, enough for a report of several pages. */
async function libraryFindings(page: Page, names: string[]) {
  for (const name of names) {
    await page.keyboard.press("Control+Alt+l");
    await page.getByLabel("Search the library").fill(name);
    await page.getByRole("dialog").getByRole("button", { name: "Add finding" }).first().click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
}

const pageCount = (page: Page) => page.getByRole("toolbar", { name: "Zoom" }).getByText(/^Page /);

test("the preview keeps its page while the report changes, and never goes blank", async ({
  page,
}) => {
  await newProject(page);
  await libraryFindings(page, ["IDOR", "SQL injection", "Reflected cross-site scripting"]);
  await openPreview(page);

  // Scroll to the fifth page, as a reader does.
  await page.getByRole("img", { name: /^Page 5 of/ }).scrollIntoViewIfNeeded();
  await page.getByRole("img", { name: /^Page 5 of/ }).evaluate((el) => {
    el.closest(".overflow-auto")?.scrollBy(0, el.getBoundingClientRect().top - 120);
  });
  await expect(pageCount(page)).toHaveText(/^Page 5 of \d+$/);

  // A change of colour makes the report again, behind the pages on screen.
  await page.getByRole("tab", { name: "Design" }).click();
  await page.getByRole("button", { name: "Colour #9B2C55" }).click();
  const progress = page.getByRole("progressbar", { name: "Typesetting the report" });
  await expect(progress).toBeVisible();
  const painted = () =>
    page.evaluate(
      () =>
        [...document.querySelectorAll<HTMLCanvasElement>('canvas[aria-label^="Page"]')].filter(
          (c) => c.width > 0,
        ).length,
    );
  while (await progress.isVisible()) {
    expect(await painted(), "a page on screen went blank").toBeGreaterThan(0);
  }
  await expect(pageCount(page)).toHaveText(/^Page 5 of \d+$/);

  // Away and back: the preview opens where it was left.
  await page.locator("#project-nav").getByRole("link", { name: "Overview" }).click();
  await page.locator("#project-nav").getByRole("link", { name: "Preview and export" }).click();
  await expect(pageCount(page)).toHaveText(/^Page 5 of \d+$/);
});

test("each open check goes to its fix, and a finished report is ready to send", async ({
  page,
}) => {
  await newProject(page);
  await blankFinding(page, "Telnet service exposed");
  await page
    .getByLabel("CVSS vector or score")
    .fill("CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N");
  await page.getByLabel("Affected asset 1").fill("10.0.4.12:23");
  const editor = page.locator("article .cm-content");
  await editor.locator(".cm-line").nth(2).click();
  await page.keyboard.type("Telnet is open. TODO add the banner.");
  await openPreview(page);

  const checks = page.getByRole("list", { name: "To review" });
  await expect(page.getByText(/^\d+ to review$/)).toBeVisible();
  // The leftover marker is named with its finding and its line.
  const todo = checks.getByRole("link", { name: /“TODO” left in F-001/ });
  await expect(todo).toContainText("Telnet is open. TODO add the banner.");

  // Each one opens the place that fixes it, with the field focused.
  await checks.getByRole("link", { name: "Prepared by is not set" }).click();
  await expect(page.getByLabel("Prepared by", { exact: true })).toBeFocused();
  await page.getByLabel("Prepared by", { exact: true }).fill("Kestrel Security");
  await page.getByLabel("Testing started").fill("2026-03-02");
  await page.getByLabel("Testing ended").fill("2026-03-13");
  await page.getByLabel("Client", { exact: true }).fill("Northwind Traders");

  await page.locator("#project-nav").getByRole("link", { name: "Preview and export" }).click();
  await checks.getByRole("link", { name: "Executive summary is not written" }).click();
  await expect(editor).toBeFocused();
  await page.keyboard.type("One finding needs attention.");

  await page.locator("#project-nav").getByRole("link", { name: "Preview and export" }).click();
  // Example text in a table is selected in its cell, so typing replaces it.
  await checks.getByRole("link", { name: "Scope still holds example text" }).click();
  await expect(page.getByLabel("Row 1, column 1")).toBeFocused();
  await page.keyboard.type("https://shop.northwind.example");
  await expect(page.getByLabel("Row 1, column 1")).toHaveText("https://shop.northwind.example");

  await page.locator("#project-nav").getByRole("link", { name: "Preview and export" }).click();
  await checks.getByRole("link", { name: /“TODO” left in F-001/ }).click();
  await expect(page).toHaveURL(/\/f\//);
  await expect(editor).toBeFocused();
  expect(await page.evaluate(() => getSelection()?.toString())).toBe(
    "Telnet is open. TODO add the banner.",
  );
  await page.keyboard.type("Telnet is open on port 23.");

  await page.locator("#project-nav").getByRole("link", { name: "Preview and export" }).click();
  await checks.getByRole("link", { name: "F-001 needs remediation" }).click();
  await expect(editor).toBeFocused();
  await page.keyboard.type("Turn off the Telnet service.");
  await expect(editor.locator(".cm-line", { hasText: "Turn off the Telnet service." })).toHaveCount(
    1,
  );

  await page.locator("#project-nav").getByRole("link", { name: "Preview and export" }).click();
  await expect(page.getByText("Ready to send")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Checks" })).toHaveText("Checks");
});

test("the design tab holds only the colour and the logo", async ({ page }) => {
  await newProject(page);
  await openPreview(page);
  await page.getByRole("tab", { name: "Design" }).click();
  const panel = page.getByRole("tabpanel");
  await expect(panel.getByRole("button", { name: "Colour #036877" })).toBeVisible();
  await expect(panel.getByRole("button", { name: "Add logo" })).toBeVisible();
  for (const gone of ["Prepared by", "Classification", "Finding ID prefix"]) {
    await expect(panel.getByLabel(gone)).toHaveCount(0);
  }
  await expect(panel).toContainText("Private notes are never included.");
});

test("a finding's Preview opens the page it starts on", async ({ page }) => {
  await newProject(page);
  await libraryFindings(page, ["IDOR", "SQL injection", "Reflected cross-site scripting"]);
  // The last finding added is open; it prints last, after the two rated higher or equal.
  await page.getByRole("button", { name: "Finding actions" }).click();
  await page.getByRole("menuitem", { name: "Preview" }).click();
  await expect(page).toHaveURL(/\/report$/);
  await expect(page.getByRole("img", { name: /^Page 1 of/ })).toBeAttached({ timeout: 30_000 });
  const count = pageCount(page);
  await expect(count).not.toHaveText(/^Page 1 of/);
  const shown = Number(/Page (\d+)/.exec((await count.textContent()) ?? "")?.[1]);
  const finding = page.getByRole("img", { name: new RegExp(`^Page ${shown} of`) });
  await expect(finding).toBeInViewport();
});

test("a long file name gives way to the breadcrumb instead of covering it", async ({ page }) => {
  await newProject(page);
  await page
    .getByLabel("Title", { exact: true })
    .fill("Quarterly external penetration test of the customer portal and the partner API");
  await setClient(page, "Northwind Traders International Holdings and Subsidiaries Limited");
  await openPreview(page);

  const bar = page.locator("header");
  const here = bar.locator('[aria-current="page"]');
  const file = bar.getByText(/\.pdf$/);
  await expect(here).toHaveText("Preview and export");
  const box = async (part: Locator) => {
    const found = await part.boundingBox();
    if (!found) throw new Error("a part of the top bar has no box");
    return found;
  };
  const [name, label, button] = [
    await box(here),
    await box(file),
    await box(bar.getByRole("button", { name: "Download PDF" })),
  ];
  // Where you are is whole, the file name starts after it and ends before the button.
  expect(await here.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(label.x).toBeGreaterThanOrEqual(name.x + name.width);
  expect(label.x + label.width).toBeLessThanOrEqual(button.x);
  // It is cut short with an ellipsis, and still says which file it is.
  await expect(file).toHaveAttribute("title", /^Northwind-Traders.*\.pdf$/);

  // On the narrowest phones there is only the breadcrumb, and it ends before the button too.
  await page.setViewportSize({ width: 360, height: 740 });
  const end = (part: { x: number; width: number }) => part.x + part.width;
  await expect
    .poll(async () => {
      const download = await box(bar.getByRole("button", { name: "Download PDF" }));
      return download.x - end(await box(here));
    })
    .toBeGreaterThanOrEqual(0);
});
