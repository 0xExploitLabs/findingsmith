import { expect, test } from "@playwright/test";
import { newProject } from "./helpers";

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

test("a project card stacks a page per finding behind its cover, and they follow the pointer", async ({
  page,
}) => {
  await newProject(page);
  for (const name of ["IDOR", "SQL injection"]) {
    await page.getByRole("button", { name: "Add finding" }).click();
    await page.getByRole("menuitem", { name: /From the library/ }).click();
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
