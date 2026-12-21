import { expect, test } from "@playwright/test";
import { newProject } from "./helpers";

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
