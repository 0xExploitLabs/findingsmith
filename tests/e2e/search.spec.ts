import { expect, test } from "@playwright/test";
import { blankFinding, newProject } from "./helpers";

test("Ctrl+K opens search, in the editor too, where the link shortcut moved aside", async ({
  page,
}) => {
  await newProject(page);
  await blankFinding(page, "Shortcuts");
  await expect(page.getByRole("button", { name: /^Search/ })).toContainText("K");
  const editor = page.locator("article .cm-content");
  await editor.locator(".cm-line").nth(2).click();
  await page.keyboard.type("See the advisory");

  await page.keyboard.press("Control+k");
  const search = page.getByLabel("Search findings and commands");
  await expect(search).toBeFocused();
  await search.fill("short");
  await expect(page.getByRole("dialog").getByRole("button", { name: /Shortcuts/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(search).toHaveCount(0);
  // Ctrl+K left the text alone; Ctrl+Shift+K is the link now.
  await expect(editor).not.toContainText("](");
  await page.keyboard.press("Control+Shift+k");
  await expect(editor).toContainText("[link text](https://)");
});

test("search lists what the query names, best match first, and forgives a slip", async ({
  page,
}) => {
  await newProject(page);
  for (const title of [
    "Unauthenticated Bull Board Queue Dashboard Exposure",
    "X-Forwarded-Host reflected in canonical/hreflang Link headers",
    "Server-Side Request Forgery (SSRF) via createPlaylist",
  ]) {
    await blankFinding(page, title);
  }
  await page.keyboard.press("Control+k");
  const search = page.getByLabel("Search findings and commands");
  const results = page.getByRole("list", { name: "Results" }).getByRole("button");

  // Its letters are in "dashboard exposure F-02" too, but only the SSRF finding names it.
  await search.fill("ssrf");
  await expect(results).toHaveCount(1);
  await expect(results).toContainText(["Server-Side Request Forgery"]);

  await search.fill("xfh");
  await expect(results).toContainText(["X-Forwarded-Host"]);
  await expect(results).toHaveCount(1);

  await search.fill("forgrey");
  await expect(results).toContainText(["Server-Side Request Forgery"]);

  // The best match is first, and Enter opens it.
  await search.fill("board");
  await expect(results.first()).toContainText("Bull Board");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Title")).toHaveValue(/Bull Board/);
});
