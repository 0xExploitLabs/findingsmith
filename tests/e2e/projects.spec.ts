import { expect, test } from "@playwright/test";
import { newProject, setClient } from "./helpers";

test("the projects page lists every project and opens its report", async ({ page }) => {
  await newProject(page);
  await page.getByRole("link", { name: "Projects" }).click();
  await expect(page.getByRole("heading", { name: "Projects" })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "External web application test", exact: true }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Actions for External web application test" }).click();
  await page.getByRole("menuitem", { name: "Preview and export" }).click();
  await expect(page.getByRole("heading", { name: "Report" })).toBeVisible();
  await expect(page.getByRole("img", { name: /^Page 1 of \d+$/ })).toBeVisible({ timeout: 30_000 });

  // The overview offers the same project again, and the way back to all of them.
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Pick up where you left off" })).toBeVisible();
  await page.getByRole("link", { name: "Your project", exact: true }).click();
  await expect(page).toHaveURL(/#\/projects$/);
});

test("a project is one row: its client, its findings by severity, what is left and when it was edited", async ({
  page,
}) => {
  await newProject(page);
  await setClient(page, "Northwind Traders");
  for (const name of ["IDOR", "SQL injection"]) {
    await page.getByRole("button", { name: "Add finding" }).click();
    await page.getByRole("menuitem", { name: /From the library/ }).click();
    await page.getByLabel("Search the library").fill(name);
    await page.getByRole("dialog").getByRole("button", { name: "Add finding" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  await page.locator("#project-nav").getByRole("link", { name: "Projects" }).click();

  const table = page.getByRole("table", { name: "Projects" });
  await expect(table.getByRole("columnheader")).toHaveText([
    "Name",
    "Client",
    "Findings",
    "Before sending",
    "Edited",
  ]);
  const row = table.getByRole("row", { name: /External web application test/ });
  await expect(row.getByRole("cell").nth(1)).toHaveText("Northwind Traders");
  // The count, then each severity found: its initial for the eye, its name for a screen reader.
  await expect(row.getByRole("cell").nth(2)).toHaveText("21CCritical1MMedium");
  await expect(row.getByRole("cell").nth(3)).toHaveText(/^\d+ to review$/);
  await expect(row.getByRole("cell").nth(4)).toHaveText("just now");
  // No picture of a report: the row is words, and the whole of it opens the project.
  await expect(page.locator(".sheet")).toHaveCount(0);
  // Forced: the click is meant to land on the link that covers the row, not on the cell.
  await row.getByRole("cell").nth(4).click({ force: true });
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue(
    "External web application test",
  );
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
  const table = page.getByRole("table", { name: "Projects" });
  const order = () => table.locator("tbody tr a").allTextContents();
  const heading = (name: string) => table.getByRole("columnheader", { name });
  // Last edited first.
  await expect.poll(order).toEqual(["Alpha network test", "Zeta API test"]);
  await expect(heading("Edited")).toHaveAttribute("aria-sort", "descending");
  // A column's heading sorts by it, and a second press turns the order round.
  await heading("Client").getByRole("button").click();
  expect(await order()).toEqual(["Zeta API test", "Alpha network test"]);
  await expect(heading("Client")).toHaveAttribute("aria-sort", "ascending");
  await heading("Client").getByRole("button").click();
  expect(await order()).toEqual(["Alpha network test", "Zeta API test"]);
  await heading("Name").getByRole("button").click();
  expect(await order()).toEqual(["Alpha network test", "Zeta API test"]);
  await expect(table.getByRole("row", { name: /Zeta API test/ })).toContainText("Acme");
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

  // Exporting says it has, here as in the project's own menu.
  await page.getByRole("button", { name: "Actions for Retest, Q3" }).click();
  const file = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Export project file" }).click();
  expect((await file).suggestedFilename()).toBe("Retest-Q3.findingsmith.json");
  await expect(page.getByText("Project exported")).toBeVisible();

  await page.getByRole("button", { name: "Actions for Retest, Q3" }).click();
  await page.getByRole("menuitem", { name: "Duplicate" }).click();
  await expect(page.getByRole("link", { name: "Retest, Q3 (copy)", exact: true })).toBeVisible();
});

test("forty projects are searched by name or client, and a phone folds each row onto two lines", async ({
  page,
}) => {
  await page.goto("/#/projects");
  await expect(page.getByRole("heading", { name: "No projects yet" })).toBeVisible();
  // Written straight to the store, as the app would after forty engagements.
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open("debrief");
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    const store = db.transaction("projects", "readwrite").objectStore("projects");
    for (let i = 0; i < 40; i++) {
      const at = new Date(Date.UTC(2026, 0, 1 + i, 12)).toISOString();
      store.put({
        id: `seed-${i}`,
        name: `Engagement ${String(i).padStart(2, "0")}`,
        client: i % 2 ? "Northwind Traders" : "Acme",
        body: "",
        idPrefix: "F",
        createdAt: at,
        updatedAt: at,
      });
    }
    await new Promise((resolve) => {
      store.transaction.oncomplete = resolve;
    });
  });
  await page.reload();
  const table = page.getByRole("table", { name: "Projects" });
  const rows = table.locator("tbody tr");
  await expect(rows).toHaveCount(40);
  await expect(rows.first()).toContainText("Engagement 39");
  // An older date is written day first, as the report writes its dates, whatever the browser's region.
  await expect(rows.first().getByRole("time")).toHaveText("9 Feb 2026");
  await page.getByRole("searchbox", { name: "Search projects" }).fill("northwind");
  await expect(rows).toHaveCount(20);
  await expect(page.getByText("20 of 40")).toBeVisible();
  await page.getByRole("searchbox").fill("no such client");
  await expect(page.getByText("No project matches “no such client”.")).toBeVisible();
  await page.getByRole("searchbox").fill("");

  // On a phone the client and the date sit under the name, and nothing runs off the screen.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(rows.first()).toContainText("Northwind Traders · 0 findings");
  await expect(table.getByRole("columnheader", { name: "Client" })).toBeHidden();
  const wide = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(wide).toBe(false);
});
