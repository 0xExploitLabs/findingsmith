import { fileURLToPath } from "node:url";
import { expect, type Page, test } from "@playwright/test";
import { blankFinding, downloadPdf, newProject, pdfText } from "./helpers";

/** A project file exported by the build before affected assets and stable IDs. */
const LEGACY = fileURLToPath(
  new URL("../fixtures/legacy-project.findingsmith.json", import.meta.url),
);

/** The findings the sidebar lists, in its order: each reads its title, then its ID. */
function listed(page: Page) {
  return page
    .locator("#project-nav")
    .getByRole("link")
    .filter({ hasText: /F-\d{3}/ });
}

/** A finding's link in the sidebar, by its ID. */
function finding(page: Page, id: string) {
  return listed(page).filter({ hasText: id });
}

test("a project file from before stable IDs keeps its IDs and every location", async ({ page }) => {
  await page.goto("/#/projects");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Import project file" }).first().click();
  await (await chooser).setFiles(LEGACY);

  // The old build printed F-01 to F-04 in severity order: the same IDs, padded.
  await expect(listed(page)).toHaveCount(4);
  await expect(listed(page)).toHaveText([
    /SQL injection in the login form\s*F-001/,
    /Open redirect after sign-in\s*F-002/,
    /Telnet service exposed\s*F-003/,
    /Server version in headers\s*F-004/,
  ]);

  // Endpoint, methods, parameter, host, port and the old list are one list now.
  await finding(page, "F-001").click();
  const assets = [
    "GET, POST https://app.example.com/login (username)",
    "app.example.com:443",
    "api.example.com",
    "admin.example.com",
  ];
  for (const [i, asset] of assets.entries()) {
    await expect(page.getByLabel(`Affected asset ${i + 1}`)).toHaveValue(asset);
  }
  await finding(page, "F-003").click();
  await expect(page.getByLabel("Affected asset 1")).toHaveValue("Port 23");

  const { text } = await pdfText(await downloadPdf(page));
  expect(text).toContain(assets.join(" "));
  expect(text).toContain("Parameter: redirect_uri");
  expect(text).toContain("F-004 Server version in headers");
});

test("IDs stay when a finding is deleted, until the findings are renumbered", async ({ page }) => {
  await newProject(page);
  for (const title of ["First", "Second", "Third"]) await blankFinding(page, title);
  await expect(listed(page)).toHaveText([/First\s*F-001/, /Second\s*F-002/, /Third\s*F-003/]);

  await finding(page, "F-002").click();
  await page.getByRole("button", { name: "Finding actions" }).click();
  await page.getByRole("menuitem", { name: "Delete finding" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete finding" }).click();
  await expect(listed(page)).toHaveText([/First\s*F-001/, /Third\s*F-003/]);

  // A new finding takes the next number, not the gap.
  await blankFinding(page, "Fourth");
  await expect(listed(page)).toHaveText([/First\s*F-001/, /Third\s*F-003/, /Fourth\s*F-004/]);

  await page
    .locator("#project-nav")
    .getByRole("link", { name: /External web application test/ })
    .click();
  await page.getByRole("button", { name: "Project actions" }).click();
  await page.getByRole("menuitem", { name: "Renumber findings" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Renumber" }).click();
  await expect(listed(page)).toHaveText([/First\s*F-001/, /Third\s*F-002/, /Fourth\s*F-003/]);
  await page.reload();
  await expect(listed(page)).toHaveText([/First\s*F-001/, /Third\s*F-002/, /Fourth\s*F-003/]);
});

test("the PDF opens on its document properties, and prints status only for a retest", async ({
  page,
}) => {
  await newProject(page);
  await blankFinding(page, "Telnet service exposed");
  await blankFinding(page, "Server version in headers");

  await page.locator("#project-nav").getByRole("link", { name: "Report details" }).click();
  await page.getByLabel("Document version").fill("1.1");
  await page.getByRole("button", { name: /^Approach/ }).click();
  await page.getByRole("menuitemradio", { name: "Grey box" }).click();
  await page.getByRole("button", { name: "Add property" }).click();
  await page.getByRole("menuitem", { name: /Reviewed by/ }).click();
  await page.getByLabel("Reviewed by", { exact: true }).fill("J. Mwangi");
  await page.getByRole("button", { name: "Add version" }).click();
  await page.getByLabel("Changes in version 1.1").fill("Retest results added");
  // The confidentiality statement starts from standard wording.
  await page.getByRole("button", { name: "Confidentiality statement" }).click();
  await expect(page.locator("article .cm-content")).toContainText(
    "This document is the property of the client named on its cover",
  );

  const first = await pdfText(await downloadPdf(page));
  const pages = first.pages;
  const properties = pages[1] ?? "";
  expect(properties).toContain("Document properties");
  for (const value of ["1.1", "Grey box", "J. Mwangi", "Kestrel Security", "Confidential"]) {
    expect(properties).toContain(value);
  }
  expect(properties).toContain("Version history");
  expect(properties).toContain("Retest results added");
  expect(properties).toContain("This document is the property of the client named on its cover");
  // Printed there, unnumbered, and not again later.
  expect(pages.slice(2).join(" ")).not.toContain("Confidentiality statement");
  expect(pages[2]).toContain("Contents");
  // A first report: every finding is Open, and no status is printed.
  expect(first.text).not.toMatch(/Status|S T A T U S/);

  await page
    .locator("#project-nav")
    .getByRole("link", { name: /Telnet/ })
    .click();
  await page.getByRole("button", { name: "Status: Open" }).click();
  await page.getByRole("menuitemradio", { name: "Fixed", exact: true }).click();
  const retest = await pdfText(await downloadPdf(page));
  expect(retest.text).toContain("Status: Fixed");
  expect(retest.text).toContain("Status: Open");
  expect(retest.text.replace(/\s/g, "")).toMatch(/SEVERITYSTATUSF-001/);
});
