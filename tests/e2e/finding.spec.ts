import { expect, test } from "@playwright/test";
import { blankFinding, downloadPdf, newProject, pdfText } from "./helpers";

test("a blank finding says what each section is for, and what it still needs", async ({ page }) => {
  await newProject(page);
  await page.getByRole("button", { name: "Add finding" }).click();
  await page.getByRole("menuitem", { name: /Blank finding/ }).click();
  const article = page.locator("article");
  await expect(article).toContainText("Needs a title, a write-up and a CVSS score");
  const editor = article.locator(".cm-content");
  await expect(editor).toContainText("What is wrong and where, in a paragraph or two.");
  await expect(editor).toContainText("How to fix it, the most effective measure first.");

  // A prompt is not text: it goes as soon as its section is written, and is never saved.
  await page.getByLabel("Title").fill("Open redirect");
  await editor.locator(".cm-line", { hasText: "What is wrong and where" }).click();
  await page.keyboard.type("The next parameter is not validated.");
  await expect(editor).not.toContainText("What is wrong and where");
  await expect(article).toContainText("Needs remediation and a CVSS score");
  await editor.locator(".cm-line", { hasText: "How to fix it" }).click();
  await page.keyboard.type("Allow only relative paths.");
  await page.getByLabel("CVSS vector or score").fill("6.1");
  await expect(article).toContainText("Ready for the report");
});

test("severity follows the CVSS score: 5.3 is Medium", async ({ page }) => {
  await newProject(page);
  await blankFinding(page, "Verbose error messages");
  const severity = page.locator("dd").first();
  await expect(severity).toContainText("set by you");

  const cvss = page.getByLabel("CVSS vector or score");
  await cvss.fill("CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N");
  await expect(page.getByTitle("CVSS 3.1")).toHaveText("5.3");
  await expect(severity).toContainText("Medium");
  await expect(severity).toContainText("from the CVSS score");

  // A bare score from another tool is rated the same way.
  await cvss.fill("9.1");
  await expect(severity).toContainText("Critical");
  await cvss.fill("not a vector");
  await expect(page.getByText("Not a valid vector or score")).toBeVisible();
});

test("rating a scored finding differently needs a reason", async ({ page }) => {
  await newProject(page);
  await page.getByRole("main").getByRole("button", { name: "Browse the library" }).click();
  await page.getByLabel("Search the library").fill("IDOR");
  await page.getByRole("dialog").getByRole("button", { name: "Add finding" }).click();
  const severity = page.locator("dd").first();
  await expect(severity).toContainText("Medium");

  // The menu is the five ratings, each a dot and a name, with the current one marked.
  await page.getByRole("button", { name: "Severity: Medium" }).click();
  await expect(page.getByRole("menuitemradio")).toHaveText([
    "Critical",
    "High",
    "Medium",
    "Low",
    "Info",
  ]);
  await expect(page.getByRole("menuitemradio", { name: "Medium" })).toBeChecked();
  await page.getByRole("menuitemradio", { name: "High" }).click();
  const dialog = page.getByRole("dialog");
  const save = dialog.getByRole("button", { name: "Rate High" });
  await expect(save).toBeDisabled();
  await dialog.getByLabel("Reason").fill("Invoices include full card holder addresses.");
  await save.click();

  await expect(severity).toContainText("High");
  await expect(severity).toContainText("adjusted from Medium");
  await expect(page.getByText("Why High:")).toBeVisible();

  await page.getByRole("button", { name: "Use CVSS" }).click();
  await expect(severity).toContainText("from the CVSS score");
});

test("only severity and status are fixed: every other property can leave the finding", async ({
  page,
}) => {
  await newProject(page);
  await blankFinding(page, "Open redirect");
  const article = page.locator("article");
  // CVSS, endpoint, host and CWE are there to fill from the start.
  await page.getByLabel("Endpoint URL").fill("https://app.example.com/login?next=");
  await page.getByRole("button", { name: "HTTP methods" }).click();
  await page.getByRole("option", { name: "GET" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "HTTP methods" })).toHaveText("GET");
  // Empty fields show a real value as their example, not an instruction.
  await expect(page.getByLabel("Host", { exact: true })).toHaveAttribute(
    "placeholder",
    "app.example.com",
  );
  await expect(page.getByLabel("CWE", { exact: true })).toHaveAttribute("placeholder", "CWE-79");
  await expect(page.getByLabel("CVSS vector or score")).toHaveAttribute(
    "placeholder",
    "CVSS:3.1/AV:N/AC:L/… or 9.8",
  );
  await expect(page.getByRole("button", { name: "Remove Severity" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Remove Status" })).toHaveCount(0);

  // A rated finding keeps its severity when its CVSS score goes.
  await page
    .getByLabel("CVSS vector or score")
    .fill("CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N");
  await expect(page.getByRole("button", { name: "Severity: Medium" })).toBeVisible();
  await expect(article).toContainText("from the CVSS score");
  for (const name of ["CVSS", "Endpoint", "Host", "CWE"]) {
    await page.getByRole("button", { name: `Remove ${name}` }).click();
  }
  await expect(page.getByLabel("CVSS vector or score")).toHaveCount(0);
  await expect(page.getByLabel("Endpoint URL")).toHaveCount(0);
  await expect(page.getByLabel("Host", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("CWE", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Severity: Medium" })).toBeVisible();
  await expect(article).toContainText("set by you");
  // Without a CVSS row, the finding no longer asks for a score.
  await expect(article).not.toContainText("a CVSS score");

  // Removed stays removed.
  await page.reload();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Open redirect");
  await expect(page.getByLabel("CVSS vector or score")).toHaveCount(0);
  await expect(page.getByLabel("Endpoint URL")).toHaveCount(0);

  // Every property, the four above included, comes back from the picker.
  await page.getByRole("button", { name: "Add property" }).click();
  await expect(page.getByRole("menuitem")).toHaveText([
    "CVSSCVSS:3.1/AV:N/…",
    "EndpointGET /api/invoices/{id}",
    "Parameterinvoice_id",
    "Hostapp.example.com",
    "Port443",
    "Affectedapi.example.com",
    "CWECWE-79",
    "CVECVE-2021-44228",
  ]);
  await page.getByRole("menuitem", { name: /Parameter/ }).click();
  await expect(page.getByLabel("Parameter", { exact: true })).toBeFocused();
  await page.keyboard.type("next");
  await page.getByRole("button", { name: "Remove Parameter" }).click();
  await expect(page.getByLabel("Parameter", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Add property" }).click();
  await page.getByRole("menuitem", { name: /CVSS/ }).click();
  await expect(page.getByLabel("CVSS vector or score")).toBeFocused();
});

test("the CVSS calculator builds the vector, and the severity follows", async ({ page }) => {
  await newProject(page);
  await blankFinding(page, "Unauthenticated admin API");
  await page.getByRole("button", { name: "Calculate" }).click();
  const dialog = page.getByRole("dialog");
  for (const metric of ["Confidentiality", "Integrity", "Availability"]) {
    await dialog
      .getByRole("group", { name: new RegExp(metric) })
      .getByText("High")
      .click();
  }
  await expect(dialog).toContainText("9.8");
  await dialog.getByRole("button", { name: "Use this score" }).click();
  await expect(page.getByLabel("CVSS vector or score")).toHaveValue(
    "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H",
  );
  await expect(page.locator("dd").first()).toContainText("Critical");
});

test("an endpoint lists every method that reaches it, and the PDF prints them all", async ({
  page,
}) => {
  await newProject(page);
  await blankFinding(page, "Missing authorisation on the user API");
  await page.getByLabel("Endpoint URL").fill("/api/v1/users/{id}");
  const trigger = page.getByRole("button", { name: "HTTP methods" });
  await expect(trigger).toHaveText("Method");

  // The list stays open while picking, and ticks each method picked.
  await trigger.click();
  const list = page.getByRole("listbox");
  await expect(list).toHaveAttribute("aria-multiselectable", "true");
  await list.getByRole("option", { name: "DELETE" }).click();
  await list.getByRole("option", { name: "GET" }).click();
  await expect(list.getByRole("option", { name: "GET" })).toHaveAttribute("aria-selected", "true");
  // And by keyboard: Space ticks the highlighted method.
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press(" ");
  await expect(list.getByRole("option", { name: "PUT" })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Escape");
  await expect(list).toHaveCount(0);
  await expect(trigger).toBeFocused();
  // Shown in the usual order, whatever the order they were picked in.
  await expect(trigger).toHaveText("GET · PUT · DELETE");

  // Unticking one takes it away; they stay after a reload.
  await trigger.click();
  await page.getByRole("option", { name: "PUT" }).click();
  await page.keyboard.press("Escape");
  await expect(trigger).toHaveText("GET · DELETE");
  await page.reload();
  await expect(page.getByRole("button", { name: "HTTP methods" })).toHaveText("GET · DELETE");
  await page.getByRole("button", { name: "HTTP methods" }).click();
  await page.getByRole("option", { name: "PATCH" }).click();
  await page.keyboard.press("Escape");

  const { text } = await pdfText(await downloadPdf(page));
  expect(text).toContain("GET · PATCH · DELETE /api/v1/users/{id}");
});
