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
  await expect(page.getByRole("img", { name: /^Page 1 of \d+$/ })).toBeVisible({ timeout: 30_000 });

  // The overview offers the same project again, and the way back to all of them.
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Pick up where you left off" })).toBeVisible();
  await page.getByRole("link", { name: "Your project", exact: true }).click();
  await expect(page).toHaveURL(/#\/projects$/);
});

test("a project card stacks a page per finding behind its cover", async ({ page }) => {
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
  // The severity mix is a chip per severity found.
  await expect(card.getByRole("list").getByRole("listitem")).toHaveText(["1Critical", "1Medium"]);
});

test("a new project can name its client, and the list sorts by name or client", async ({
  page,
}) => {
  await page.goto("/#/projects");
  for (const [name, client] of [
    ["Zeta API test", "Acme"],
    ["Alpha network test", "Northwind Traders"],
  ] as const) {
    await page.goto("/#/projects");
    await page.getByRole("button", { name: "New project" }).first().click();
    await page.getByLabel("Project name").fill(name);
    await page.getByLabel("Client").fill(client);
    await page.getByRole("button", { name: "Create project" }).click();
    await expect(page.getByLabel("Title", { exact: true })).toHaveValue(name);
  }
  await page.goto("/#/projects");
  const names = page
    .getByRole("list", { name: "Projects" })
    .getByRole("listitem")
    .locator("a")
    .first();
  const order = () =>
    page
      .getByRole("list", { name: "Projects" })
      .locator(":scope > li")
      .evaluateAll((cards) => cards.map((c) => c.querySelector("a")?.textContent));
  // Last edited first.
  expect(await order()).toEqual(["Alpha network test", "Zeta API test"]);
  await expect(names).toBeVisible();
  await page.getByRole("button", { name: /^Sort by/ }).click();
  await page
    .getByRole("menuitemradio", { name: "Client" })
    .or(page.getByRole("menuitem", { name: "Client" }))
    .click();
  expect(await order()).toEqual(["Zeta API test", "Alpha network test"]);
  await expect(page.getByRole("listitem").filter({ hasText: "Zeta API test" })).toContainText(
    "Acme",
  );
  // Few projects need no search field.
  await expect(page.getByRole("searchbox")).toHaveCount(0);
});

test("dragging a file over the projects page shows where to drop it", async ({ page }) => {
  await page.goto("/#/projects");
  const file = await page.evaluateHandle(() => {
    const data = new DataTransfer();
    data.items.add(new File(["{}"], "project.findingsmith.json", { type: "application/json" }));
    return data;
  });
  await page.dispatchEvent("[data-scroller]", "dragover", { dataTransfer: file });
  await expect(page.getByText("Drop the project file to import it")).toBeVisible();
  await page.dispatchEvent("[data-scroller]", "dragleave", { dataTransfer: file });
  await expect(page.getByText("Drop the project file to import it")).toHaveCount(0);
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
