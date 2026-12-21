import { fileURLToPath } from "node:url";
import { expect, type Page, test } from "@playwright/test";
import { blankFinding, downloadPdf, newProject, pdfText } from "./helpers";

/** A project file exported by the build before affected assets and stable IDs. */
const LEGACY = fileURLToPath(
  new URL("../fixtures/legacy-project.findingsmith.json", import.meta.url),
);

/** The findings the sidebar lists, in its order: each reads its ID, then its title. */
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
    /F-001\s*SQL injection in the login form/,
    /F-002\s*Open redirect after sign-in/,
    /F-003\s*Telnet service exposed/,
    /F-004\s*Server version in headers/,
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
  await expect(listed(page)).toHaveText([/F-001\s*First/, /F-002\s*Second/, /F-003\s*Third/]);

  await finding(page, "F-002").click();
  await page.getByRole("button", { name: "Finding actions" }).click();
  await page.getByRole("menuitem", { name: "Delete finding" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete finding" }).click();
  await expect(listed(page)).toHaveText([/F-001\s*First/, /F-003\s*Third/]);

  // A new finding takes the next number, not the gap.
  await blankFinding(page, "Fourth");
  await expect(listed(page)).toHaveText([/F-001\s*First/, /F-003\s*Third/, /F-004\s*Fourth/]);

  await page.locator("#project-nav").getByRole("link", { name: "Overview" }).click();
  await page.getByRole("button", { name: "Project actions" }).click();
  await page.getByRole("menuitem", { name: "Renumber findings" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Renumber" }).click();
  await expect(listed(page)).toHaveText([/F-001\s*First/, /F-002\s*Third/, /F-003\s*Fourth/]);
  await page.reload();
  await expect(listed(page)).toHaveText([/F-001\s*First/, /F-002\s*Third/, /F-003\s*Fourth/]);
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

test("the report's metadata is all in the report details rail, set from the keyboard", async ({
  page,
}) => {
  await newProject(page);
  await page.locator("#project-nav").getByRole("link", { name: "Report details" }).click();
  const rail = page.getByRole("complementary", { name: "Report details" });
  await expect(rail.getByRole("region")).toHaveText([
    /^Engagement/,
    /^Document/,
    /^People/,
    /^Version history/,
  ]);
  // An empty field shows an example value.
  await expect(rail.getByLabel("Client", { exact: true })).toHaveAttribute(
    "placeholder",
    "Northwind Traders Ltd",
  );
  await expect(rail.getByLabel("Assessors", { exact: true })).toHaveAttribute(
    "placeholder",
    "A. Okafor, M. Lindqvist",
  );
  // The centre is the title and the text, nothing else.
  await expect(page.locator("article").locator("input:not([type=file]), select")).toHaveCount(0);

  // A date is typed part by part.
  await rail.getByLabel("Testing started").focus();
  await page.keyboard.type("03092026");
  await expect(rail.getByLabel("Testing started")).toHaveValue("2026-03-09");

  await rail.getByRole("button", { name: "Approach: not stated" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toBeFocused();
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(rail.getByRole("button", { name: "Approach: Grey box" })).toBeFocused();

  // Each new version is the next one, dated today; the document takes it on.
  await rail.getByRole("button", { name: "Add version" }).click();
  await rail.getByRole("button", { name: "Add version" }).click();
  await expect(rail.getByLabel("Version of row 1")).toHaveValue("1.0");
  await expect(rail.getByLabel("Version of row 2")).toHaveValue("1.1");
  await expect(rail.getByLabel("Document version")).toHaveValue("1.1");
  await rail.getByRole("button", { name: "Remove version 1.1" }).click();
  await expect(rail.getByLabel("Version of row 2")).toHaveCount(0);
});
