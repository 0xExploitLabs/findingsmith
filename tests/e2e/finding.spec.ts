import { expect, test } from "@playwright/test";
import { blankFinding, downloadPdf, newProject, pdfText } from "./helpers";

test("a blank finding says what each section is for, and what it still needs", async ({ page }) => {
  await newProject(page);
  await page.getByRole("button", { name: "Add finding" }).click();
  await page.getByRole("menuitem", { name: /Blank finding/ }).click();
  const article = page.locator("article");
  await expect(article).toContainText(
    "Needs a title, a write-up, affected assets and a CVSS score",
  );
  // The five sections most reports share, in their order.
  await expect(article.locator(".cm-lp-h2")).toHaveText([
    "Description",
    "Impact",
    "Steps to reproduce",
    "Remediation",
    "References",
  ]);
  await expect(article.getByRole("button", { name: "Retest results" })).toBeVisible();
  const editor = article.locator(".cm-content");
  await expect(editor).toContainText("What is wrong and where, in a paragraph or two.");
  await expect(editor).toContainText("How to fix it, the most effective measure first.");

  // A prompt is not text: it goes as soon as its section is written, and is never saved.
  await page.getByLabel("Title").fill("Open redirect");
  await editor.locator(".cm-line", { hasText: "What is wrong and where" }).click();
  await page.keyboard.type("The next parameter is not validated.");
  await expect(editor).not.toContainText("What is wrong and where");
  await expect(article).toContainText("Needs remediation, affected assets and a CVSS score");
  await editor.locator(".cm-line", { hasText: "How to fix it" }).click();
  await page.keyboard.type("Allow only relative paths.");
  await page.getByLabel("CVSS vector or score").fill("6.1");
  await expect(article).toContainText("Needs affected assets");
  await page.getByLabel("Affected asset 1").fill("https://app.example.com/login");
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
  await page.getByRole("main").getByRole("button", { name: "Add from the library" }).click();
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

test("severity, status and affected assets stay; CVSS, CWE and CVE can leave the finding", async ({
  page,
}) => {
  await newProject(page);
  await blankFinding(page, "Open redirect");
  const article = page.locator("article");
  // A new finding has a CVSS row; CWE and CVE come from the picker.
  await expect(page.locator("article dl dt")).toHaveText([
    "Severity",
    "Status",
    "Affected assets",
    "CVSS",
  ]);
  // Empty fields show a real value as their example, not an instruction.
  await expect(page.getByLabel("Affected asset 1")).toHaveAttribute(
    "placeholder",
    "https://app.example.com/login",
  );
  await expect(page.getByLabel("CVSS vector or score")).toHaveAttribute(
    "placeholder",
    "CVSS:3.1/AV:N/AC:L/… or 9.8",
  );
  for (const name of ["Severity", "Status", "Affected assets"]) {
    await expect(page.getByRole("button", { name: `Remove ${name}` })).toHaveCount(0);
  }

  // A rated finding keeps its severity when its CVSS score goes.
  await page
    .getByLabel("CVSS vector or score")
    .fill("CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N");
  await expect(page.getByRole("button", { name: "Severity: Medium" })).toBeVisible();
  await expect(article).toContainText("from the CVSS score");
  await page.getByRole("button", { name: "Remove CVSS" }).click();
  await expect(page.getByLabel("CVSS vector or score")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Severity: Medium" })).toBeVisible();
  await expect(article).toContainText("set by you");
  // Without a CVSS row, the finding no longer asks for a score.
  await expect(article).not.toContainText("a CVSS score");

  // Removed stays removed.
  await page.reload();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Open redirect");
  await expect(page.getByLabel("CVSS vector or score")).toHaveCount(0);

  // Every property comes back from the picker.
  await page.getByRole("button", { name: "Add property" }).click();
  await expect(page.getByRole("menuitem")).toHaveText([
    "CVSSCVSS:3.1/AV:N/…",
    "CWECWE-79",
    "CVECVE-2021-44228",
  ]);
  await page.getByRole("menuitem", { name: /CWE/ }).click();
  await expect(page.getByLabel("CWE", { exact: true })).toBeFocused();
  await page.keyboard.type("CWE-601");
  await page.getByRole("button", { name: "Remove CWE" }).click();
  await expect(page.getByLabel("CWE", { exact: true })).toHaveCount(0);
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

test("affected assets are a list: Enter adds a line, Backspace removes one, a paste adds all", async ({
  page,
}) => {
  await newProject(page);
  await blankFinding(page, "Missing authorisation on the user API");
  const line = (n: number) => page.getByLabel(`Affected asset ${n}`);

  await line(1).click();
  await page.keyboard.type("https://app.example.com/api/v1/users/{id}");
  await page.keyboard.press("Enter");
  await expect(line(2)).toBeFocused();
  await page.keyboard.type("10.0.4.12:445");
  await page.keyboard.press("Enter");

  // Several lines pasted at once each become an asset.
  await line(3).evaluate((el) => {
    const data = new DataTransfer();
    data.setData("text/plain", "Password reset\nadmin.example.com\n");
    el.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }),
    );
  });
  await expect(line(4)).toBeFocused();
  await expect(line(4)).toHaveValue("admin.example.com");

  // Backspace on an empty line takes it away and goes back up.
  await page.keyboard.press("Enter");
  await expect(line(5)).toBeFocused();
  await page.keyboard.press("Backspace");
  await expect(line(5)).toHaveCount(0);
  await expect(line(4)).toBeFocused();

  const assets = [
    "https://app.example.com/api/v1/users/{id}",
    "10.0.4.12:445",
    "Password reset",
    "admin.example.com",
  ];
  await page.reload();
  for (const [i, asset] of assets.entries()) await expect(line(i + 1)).toHaveValue(asset);

  const { text } = await pdfText(await downloadPdf(page));
  // A letter-spaced label reads back with spaces between its letters.
  expect(text.replace(/\s/g, "")).toContain("AFFECTEDASSETS");
  expect(text).toContain(assets.join(" "));
});
