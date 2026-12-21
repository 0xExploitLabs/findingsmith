import { expect, test } from "@playwright/test";
import { newProject } from "./helpers";

test("a new project opens on the library, and the report's own text has a place of its own", async ({
  page,
}) => {
  await newProject(page);
  const nav = page.locator("#project-nav");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "Add the first finding" })).toBeVisible();
  // The sidebar shows the report's shape: overview, report details and its sections, then the rest.
  await expect(nav.getByRole("navigation", { name: "Report" }).getByRole("link")).toHaveText([
    "Overview",
    "Report details",
    "Executive summary",
    "Scope",
    "Methodology",
  ]);
  await expect(nav.getByText("No findings yet")).toBeVisible();
  await expect(
    nav.getByRole("navigation", { name: "Library and export" }).getByRole("link"),
  ).toHaveText([/^Preview and export/]);

  // A starting point opens the library on that finding.
  await main.getByRole("button", { name: /^SQL injection/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "SQL injection" })).toBeVisible();
  await dialog.getByRole("button", { name: "Add finding" }).click();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("SQL injection");

  // The overview now lists the finding, and says what the report still needs.
  await nav.getByRole("link", { name: "Overview" }).click();
  await expect(main.getByRole("row", { name: /SQL injection/ })).toContainText("Critical");
  const report = main.getByRole("complementary", { name: /^Before sending/ });
  await expect(report).toContainText("Executive summary is not written");
  await report.getByRole("link", { name: "Executive summary is not written" }).click();
  await expect(page).toHaveURL(/\/details$/);
  await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toContainText(
    "Report details",
  );
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue(
    "External web application test",
  );
  const editor = page.locator("article .cm-content");
  await expect(editor).toContainText("Executive summary");
  await editor.locator(".cm-line", { hasText: "What was tested, how it held up" }).click();
  await page.keyboard.type("The application held up well.");
  await expect(editor).not.toContainText("What was tested, how it held up");

  await nav.getByRole("link", { name: "Preview and export" }).click();
  await expect(page).toHaveURL(/\/report$/);
  await page.getByRole("button", { name: /passed$/ }).click();
  await expect(page.getByText("Executive summary is written")).toBeVisible();
});

test("the sidebar's sections follow the report's headings and open the editor there", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 600 });
  await newProject(page);
  const nav = page.locator("#project-nav");
  const sections = nav.getByRole("list", { name: "Report sections" });
  await nav.getByRole("link", { name: "Report details" }).click();
  const editor = page.locator("article .cm-content");
  await editor.locator(".cm-line", { hasText: "Methodology" }).click();
  await page.keyboard.press("End");
  await page.keyboard.type(" and tools");
  await expect(sections.getByRole("link")).toHaveText([
    "Executive summary",
    "Scope",
    "Methodology and tools",
  ]);
  // A long section pushes the last one below the fold; its link brings it back.
  await editor.locator(".cm-line", { hasText: "What was tested" }).click();
  await page.keyboard.type("Line\n".repeat(40));
  const heading = editor.locator(".cm-line", { hasText: "Methodology and tools" });
  await page.getByRole("link", { name: "Overview" }).click();
  await sections.getByRole("link", { name: "Methodology and tools" }).click();
  await expect(page).toHaveURL(/\/details$/);
  await expect(heading).toBeInViewport();
  const top = (await heading.boundingBox())?.y ?? 0;
  expect(top).toBeLessThan(200);
});
