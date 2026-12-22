import { expect, type Locator, type Page, test } from "@playwright/test";
import { blankFinding, downloadPdf, newProject, pdfText } from "./helpers";

/** What the finding still lacks, in the top bar beside its ID. Not there when it lacks nothing. */
function needs(page: Page) {
  return page.locator("header").getByRole("button", { name: /^Needs/ });
}

test("a blank finding says what each section is for, and what it still needs", async ({ page }) => {
  await newProject(page);
  await page.getByRole("button", { name: "Add finding" }).click();
  await page.getByRole("menuitem", { name: /Blank finding/ }).click();
  const article = page.locator("article");
  await expect(needs(page)).toHaveText("Needs 5 things");
  await needs(page).click();
  await expect(page.getByRole("menuitem")).toHaveText([
    "Title",
    "Write-up",
    "Remediation",
    "Affected assets",
    "CVSS score",
  ]);
  await page.keyboard.press("Escape");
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
  await expect(needs(page)).toHaveText("Needs 3 things");
  await editor.locator(".cm-line", { hasText: "How to fix it" }).click();
  await page.keyboard.type("Allow only relative paths.");
  await page.getByLabel("CVSS vector or score").fill("6.1");
  // The last thing is named, and the button goes straight to where it is filled in.
  await expect(needs(page)).toHaveAccessibleName("Needs affected assets");
  await needs(page).click();
  await expect(page.getByLabel("Affected asset 1")).toBeFocused();
  await page.keyboard.type("https://app.example.com/login");
  // A complete finding says nothing: no count, no tick, no "ready".
  await expect(needs(page)).toHaveCount(0);
  await expect(page.getByText(/ready/i)).toHaveCount(0);
});

test("the writing starts under the title, with every property in the rail", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await newProject(page);
  await page.getByRole("main").getByRole("button", { name: "Add from the library" }).click();
  await page.getByLabel("Search the library").fill("SQL injection");
  await page.getByRole("dialog").getByRole("option").first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Add finding" }).click();

  const article = page.locator("article");
  const title = await page.getByLabel("Title", { exact: true }).boundingBox();
  const description = await article.locator(".cm-lp-h2", { hasText: "Description" }).boundingBox();
  expect((description?.y ?? 900) - (title?.y ?? 0)).toBeLessThan(200);
  // The whole description and the start of Impact, without scrolling.
  await expect(article.locator(".cm-lp-h2", { hasText: "Impact" })).toBeInViewport();
  await expect(
    article.locator(".cm-line", { hasText: /^An unauthenticated attacker/ }),
  ).toBeInViewport();

  // One list of properties, in the order a finding is filled in, with nothing to fold.
  const rail = page.getByRole("complementary", { name: "Finding details" });
  for (const property of ["Severity", "CVSS", "Assets", "CWE", "CVE", "Status"]) {
    await expect(rail.getByText(property, { exact: true })).toBeInViewport();
  }
  await expect(rail.locator("[aria-expanded]:not([aria-haspopup])")).toHaveCount(0);
  await expect(rail.getByLabel("CWE", { exact: true })).toHaveValue("CWE-89");
  await expect(rail.getByRole("link", { name: "Open CWE-89 on cwe.mitre.org" })).toHaveAttribute(
    "href",
    "https://cwe.mitre.org/data/definitions/89.html",
  );
});

test("the keyboard goes from the title into the write-up, then to the rail", async ({ page }) => {
  await newProject(page);
  await blankFinding(page, "Open redirect");
  // Enter in the title starts the first section.
  await page.keyboard.press("Enter");
  await page.keyboard.type("The next parameter is not validated.");
  await expect(page.locator("article .cm-line").nth(2)).toHaveText(
    "The next parameter is not validated.",
  );

  // Escape lets Tab leave the write-up; the section buttons, then the rail.
  // CodeMirror lets Tab out for a short while after Escape, so a slow machine tries again.
  await expect(async () => {
    await page.locator("article .cm-content").focus();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Summary" })).toBeFocused({ timeout: 500 });
  }).toPass();
  const rail = page.getByRole("complementary", { name: "Finding details" });
  for (let i = 0; i < 12; i++) {
    if (await rail.evaluate((el) => el.contains(document.activeElement))) break;
    await page.keyboard.press("Tab");
  }
  await expect(rail.getByRole("tab", { name: "Details" })).toBeFocused();

  // Every property is set from the keyboard.
  await page.getByRole("button", { name: "Severity: Medium" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Severity: High" })).toBeFocused();
  await page.getByRole("button", { name: "Status: Open" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Status: Fixed" })).toBeVisible();
  await page.getByLabel("CWE", { exact: true }).focus();
  await page.keyboard.type("CWE-601");
  await expect(page.getByLabel("CWE", { exact: true })).toHaveValue("CWE-601");
});

test("an open menu keeps its place while the page behind it saves", async ({ page }) => {
  await page.clock.install();
  await newProject(page);
  await blankFinding(page, "Open redirect");
  // The clock is held, so the save of this edit lands exactly while the menu is open.
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 100);
  await page.getByLabel("Title", { exact: true }).pressSequentially(" in the login");
  await expect(page.getByText("Saving", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Severity: Medium" }).focus();
  await page.keyboard.press("Enter");
  await page.clock.runFor(100);
  await expect(page.getByRole("menu")).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await page.clock.runFor(2000);
  await expect(page.getByText("Saved in this browser", { exact: true })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Severity: High" })).toBeFocused();
});

test("severity follows the CVSS score: 5.3 is Medium", async ({ page }) => {
  await newProject(page);
  await blankFinding(page, "Verbose error messages");
  const rail = page.getByRole("complementary", { name: "Finding details" });
  await expect(rail).toContainText("until scored");

  const cvss = page.getByLabel("CVSS vector or score");
  await cvss.fill("CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N");
  // The score stands beside the rating it gave.
  await expect(page.getByRole("button", { name: "Severity: Medium" })).toBeVisible();
  await expect(rail.getByText(/^CVSS score 5\.3$/)).toBeVisible();
  await expect(rail).not.toContainText("until scored");

  // A bare score from another tool is rated the same way.
  await cvss.fill("9.1");
  await expect(page.getByRole("button", { name: "Severity: Critical" })).toBeVisible();
  await cvss.fill("not a vector");
  // What is wrong is said in words, with what a vector must look like.
  await expect(page.getByLabel("CVSS vector or score")).toHaveAccessibleDescription(
    'The vector must start with "CVSS:3.1/" or "CVSS:4.0/".',
  );
});

test("rating a scored finding differently needs a reason", async ({ page }) => {
  await newProject(page);
  await page.getByRole("main").getByRole("button", { name: "Add from the library" }).click();
  await page.getByLabel("Search the library").fill("IDOR");
  await page.getByRole("dialog").getByRole("button", { name: "Add finding" }).click();
  const rail = page.getByRole("complementary", { name: "Finding details" });
  await expect(page.getByRole("button", { name: "Severity: Medium" })).toBeVisible();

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

  await expect(page.getByRole("button", { name: "Severity: High" })).toBeVisible();
  await expect(rail).toContainText(
    "Adjusted from Medium: Invoices include full card holder addresses.",
  );

  await page.getByRole("button", { name: "Use CVSS" }).click();
  await expect(page.getByRole("button", { name: "Severity: Medium" })).toBeVisible();
  await expect(rail).not.toContainText("Adjusted from");
});

test("every property has its row from the start; only the CVSS score can leave the finding", async ({
  page,
}) => {
  await newProject(page);
  await blankFinding(page, "Open redirect");
  const rail = page.getByRole("complementary", { name: "Finding details" });
  await expect(rail).toContainText(/Severity.*CVSS.*Assets.*CWE.*CVE.*Status/s);
  // Empty fields show a real value as their example, not an instruction.
  await expect(page.getByLabel("Affected asset 1")).toHaveAttribute(
    "placeholder",
    "https://app.example.com",
  );
  await expect(page.getByLabel("CVSS vector or score")).toHaveAttribute(
    "placeholder",
    "Vector or 9.8",
  );
  await expect(page.getByLabel("CWE", { exact: true })).toHaveAttribute("placeholder", "CWE-79");
  await expect(page.getByLabel("CVE", { exact: true })).toHaveAttribute(
    "placeholder",
    "CVE-2021-44228",
  );

  // A rated finding keeps its severity when its CVSS score goes.
  await page
    .getByLabel("CVSS vector or score")
    .fill("CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N");
  await expect(page.getByRole("button", { name: "Severity: Medium" })).toBeVisible();
  await page.getByRole("button", { name: "Remove CVSS" }).click();
  await expect(page.getByLabel("CVSS vector or score")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Severity: Medium" })).toBeVisible();
  await expect(rail).toContainText("Not scored");
  // Without CVSS, the finding no longer asks for a score.
  await needs(page).click();
  await expect(page.getByRole("menuitem")).toHaveText([
    "Write-up",
    "Remediation",
    "Affected assets",
  ]);
  await page.keyboard.press("Escape");

  // Removed stays removed.
  await page.reload();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Open redirect");
  await expect(page.getByLabel("CVSS vector or score")).toHaveCount(0);

  // It comes back from the value that says it is not scored.
  await page.getByRole("button", { name: "Add CVSS" }).click();
  await expect(page.getByLabel("CVSS vector or score")).toBeFocused();
});

test("a CVSS vector reads as its version and score, then its metrics a group to a line", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await newProject(page);
  await blankFinding(page, "Open redirect");
  const rail = page.getByRole("complementary", { name: "Finding details" });
  const cvss = page.getByLabel("CVSS vector or score");
  await cvss.fill("CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N");
  await page.getByLabel("Title", { exact: true }).focus();

  // The version and the score lead, on the line of the row's two controls.
  const top = async (shown: Locator) => Math.round((await shown.boundingBox())?.y ?? Number.NaN);
  const lineOf = (text: string) => top(rail.getByText(text, { exact: true }));
  await expect(rail.getByText("v3.1", { exact: true })).toBeVisible();
  await expect(rail.getByText("6.1", { exact: true })).toBeVisible();
  const calculator = rail.getByRole("button", { name: "Calculator" });
  const remove = rail.getByRole("button", { name: "Remove CVSS" });
  expect(Math.abs((await top(calculator)) - (await lineOf("v3.1")))).toBeLessThan(10);
  expect(await top(remove)).toBe(await top(calculator));

  // Then the exploitability metrics on one line, and scope and impact on the next.
  const exploitability = ["AV:N/", "AC:L/", "PR:N/", "UI:R"];
  const impact = ["S:C/", "C:L/", "I:L/", "A:N"];
  for (const metric of [...exploitability, ...impact]) {
    await expect(rail.getByText(metric, { exact: true })).toBeVisible();
  }
  const first = new Set(await Promise.all(exploitability.map(lineOf)));
  const second = new Set(await Promise.all(impact.map(lineOf)));
  expect(first.size).toBe(1);
  expect(second.size).toBe(1);
  expect([...second][0]).toBeGreaterThan([...first][0] ?? Number.NaN);

  // Clicking it edits it as one line of text, whole.
  await rail.getByText("AV:N/", { exact: true }).click({ force: true });
  await expect(cvss).toBeFocused();
  await expect(cvss).toHaveValue("CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N");

  // A 4.0 vector, much longer, breaks between its own groups.
  await cvss.fill("CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N");
  await page.getByLabel("Title", { exact: true }).focus();
  await expect(rail.getByText("v4.0", { exact: true })).toBeVisible();
  const lines = await Promise.all(["AV:N/", "UI:N", "VC:H/", "VA:H", "SC:N/", "SA:N"].map(lineOf));
  expect(lines[0]).toBe(lines[1]);
  expect(lines[2]).toBe(lines[3]);
  expect(lines[4]).toBe(lines[5]);
  expect(new Set(lines).size).toBe(3);
});

test("the sections of a finding are one menu in the top bar, and choosing one goes to it", async ({
  page,
}) => {
  await newProject(page);
  await blankFinding(page, "Open redirect");
  // A short window, so the last section starts out of sight.
  await page.setViewportSize({ width: 1440, height: 420 });
  const references = page.locator("article .cm-lp-h2", { hasText: "References" });
  await expect(references).not.toBeInViewport();
  // Nothing floats over the write-up: the outline is a button beside the other actions.
  await page.locator("header").getByRole("button", { name: "On this page" }).click();
  await expect(page.getByRole("menuitemradio")).toHaveText([
    "Description",
    "Impact",
    "Steps to reproduce",
    "Remediation",
    "References",
  ]);
  await page.getByRole("menuitemradio", { name: "References" }).click();
  await expect(references).toBeInViewport();
});

test("the CVSS calculator builds the vector, and the severity follows", async ({ page }) => {
  await newProject(page);
  await blankFinding(page, "Unauthenticated admin API");
  await page.getByRole("button", { name: "Calculator" }).click();
  const calculator = page.getByRole("dialog", { name: "CVSS 3.1 calculator" });
  for (const metric of ["Confidentiality", "Integrity", "Availability"]) {
    await calculator
      .getByRole("group", { name: new RegExp(metric) })
      .getByText("High")
      .click();
  }
  await expect(calculator).toContainText("9.8");
  // It floats beside the rail, so the finding stays in sight.
  await expect(page.getByLabel("Title", { exact: true })).toBeInViewport();
  await calculator.getByRole("button", { name: "Use this vector" }).click();
  await expect(page.getByLabel("CVSS vector or score")).toHaveValue(
    "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H",
  );
  await expect(page.getByRole("button", { name: "Severity: Critical" })).toBeVisible();
});

test("the calculator says why it starts empty on a 4.0 vector, and Cancel keeps that vector", async ({
  page,
}) => {
  const v4 = "CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N";
  await newProject(page);
  await blankFinding(page, "Unauthenticated admin API");
  const field = page.getByLabel("CVSS vector or score");
  await field.fill(v4);
  await page.getByRole("button", { name: "Calculator" }).click();
  const calculator = page.getByRole("dialog", { name: "CVSS 3.1 calculator" });
  // It builds 3.1 only: it says so, and that using its vector replaces the 4.0 one.
  await expect(calculator.getByRole("note")).toContainText("CVSS 4.0 vector");
  await expect(calculator.getByRole("note")).toContainText("replace");
  await calculator.getByRole("button", { name: "Cancel" }).click();
  await expect(field).toHaveValue(v4);

  // A 3.1 vector is read into the calculator, so there is nothing to explain.
  await field.fill("CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H");
  await page.getByRole("button", { name: "Calculator" }).click();
  await expect(calculator).toContainText("9.8");
  await expect(calculator.getByRole("note")).toHaveCount(0);
});

test("private notes are a tab of the rail and never reach the PDF", async ({ page }) => {
  await newProject(page);
  await blankFinding(page, "Default credentials on Jenkins");
  const notesTab = page.getByRole("tab", { name: /Notes/ });
  await expect(notesTab).toHaveAccessibleName("Notes");
  await notesTab.click();
  const panel = page.getByRole("tabpanel", { name: /Notes/ });
  await expect(panel).toContainText("Never in the report");
  await panel.getByLabel("Private notes").click();
  await page.keyboard.type("Logged in as admin with admin:admin123.");
  // A dot on the tab says there are notes.
  await expect(notesTab).toHaveAccessibleName(/has notes/);

  // The tab stays chosen from one finding to the next.
  await blankFinding(page, "Server version in headers");
  await expect(page.getByRole("tab", { name: /Notes/ })).toHaveAttribute("aria-selected", "true");

  const { text } = await pdfText(await downloadPdf(page));
  expect(text).toContain("Default credentials on Jenkins");
  expect(text).not.toContain("admin123");
});

test("the rail folds with its button and the shortcut, and stays that way", async ({ page }) => {
  await newProject(page);
  await blankFinding(page, "Open redirect");
  const rail = page.getByRole("complementary", { name: "Finding details" });
  await expect(rail).toBeVisible();
  await page.getByRole("button", { name: "Hide side panel" }).click();
  await expect(rail).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Open redirect");
  await expect(rail).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+.");
  await expect(rail).toBeVisible();
  await page.reload();
  await expect(rail).toBeVisible();
});

test("on a phone a summary line and a sheet stand in for the rail", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await newProject(page);
  await page.getByRole("main").getByRole("button", { name: "Add from the library" }).click();
  await page.getByLabel("Search the library").fill("IDOR");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("option").first().click();
  await dialog.getByRole("button", { name: "Add finding" }).click();
  const rail = page.getByRole("complementary", { name: "Finding details" });
  await expect(rail).toHaveCount(0);

  await page.getByRole("button", { name: "Show finding details" }).click();
  await page.getByLabel("Affected asset 1").fill("https://app.example.com/api/invoices/{id}");
  await page.keyboard.press("Enter");
  await page.keyboard.type("https://app.example.com/api/orders/{id}");
  await page.keyboard.press("Escape");
  await expect(rail).toHaveCount(0);

  const summary = page.getByRole("button", { name: "Show finding details" });
  await expect(summary).toContainText("Medium");
  await expect(summary).toContainText("Open");
  await expect(summary).toContainText("https://app.example.com/api/invoices/{id}");
  await expect(summary).toContainText("+1");
  const box = await summary.boundingBox();
  expect((box?.x ?? 0) + (box?.width ?? 999)).toBeLessThanOrEqual(390);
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

test("removing the CVSS score can be undone", async ({ page }) => {
  await newProject(page);
  await blankFinding(page, "Open redirect");
  const cvss = page.getByLabel("CVSS vector or score");
  await cvss.fill("CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N");
  await page.getByRole("button", { name: "Remove CVSS" }).click();
  await expect(cvss).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(cvss).toHaveValue("CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N");
});

test("a field of the rail shows a ring when the keyboard reaches it", async ({ page }) => {
  await newProject(page);
  await blankFinding(page, "Open redirect");
  await page.getByLabel("CVE", { exact: true }).focus();
  await page.keyboard.press("Shift+Tab");
  const cwe = page.getByLabel("CWE", { exact: true });
  await expect(cwe).toBeFocused();
  const ring = await cwe.evaluate((el) => {
    const { outlineStyle, outlineWidth } = getComputedStyle(el);
    return `${outlineWidth} ${outlineStyle}`;
  });
  expect(ring).toBe("2px solid");
});

test("the title shows all of its lines when the window gets narrower", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await newProject(page);
  await blankFinding(page, "Stored cross-site scripting in the subject of a support ticket");
  const title = page.getByLabel("Title", { exact: true });
  await page.setViewportSize({ width: 390, height: 844 });
  // Nothing of the title is cut off under its box.
  await expect
    .poll(() => title.evaluate((el) => el.scrollHeight - el.clientHeight))
    .toBeLessThanOrEqual(0);
  const box = await title.boundingBox();
  expect(box?.height).toBeGreaterThan(40);
});
