import { expect, type Page, test } from "@playwright/test";
import {
  blankFinding,
  downloadPdf,
  newProject,
  pdfRuns,
  pdfText,
  slash,
  storedBodies,
  storedTitles,
} from "./helpers";

test("typing a code fence closes it, so the text after stays prose", async ({ page }) => {
  await newProject(page);
  await blankFinding(page, "Fences");
  const editor = page.locator("article .cm-content");
  await editor.locator(".cm-line").nth(2).click();
  await page.keyboard.type("```");
  // The closing fence appears at once: the headings below are still headings.
  await expect(editor.locator(".cm-lp-h2", { hasText: "Impact" })).toBeVisible();
  await page.keyboard.press("Enter");
  await page.keyboard.type("echo hi");
  await page.keyboard.press("Enter");
  await page.keyboard.type("```");
  await page.keyboard.press("Enter");
  await page.keyboard.type("After the block.");

  await expect(editor.locator(".cm-lp-codeline")).toHaveCount(3);
  await expect(
    editor.locator(".cm-line:not(.cm-lp-codeline)", { hasText: "After the block." }),
  ).toBeVisible();
});

test("typing / opens a menu of blocks, filtered as you type", async ({ page }) => {
  await newProject(page);
  await blankFinding(page, "Slash menu");
  const editor = page.locator("article .cm-content");
  await editor.locator(".cm-line").nth(2).click();
  await page.keyboard.type("/");
  const menu = page.locator(".cm-tooltip-autocomplete");
  // The formatting entries lead without a heading; the later groups keep theirs.
  await expect(menu.getByRole("option", { name: /Heading 1/ })).toBeVisible();
  await expect(menu).not.toContainText("Basic formatting");
  await expect(menu).toContainText("Code blocks");
  await page.keyboard.type("tab");
  await expect(menu.getByRole("option")).toHaveCount(1);
  await expect(menu.getByRole("option", { name: /Table/ })).toBeVisible();
});

test("/table is a table at once, filled in cell by cell with no Markdown in sight", async ({
  page,
}) => {
  await newProject(page);
  await blankFinding(page, "Tables");
  const editor = page.locator("article .cm-content");
  await editor.locator(".cm-line").nth(2).click();
  await slash(page, "table");

  // The grid is there without moving the cursor away, and the caret is in its first cell.
  const table = editor.locator(".cm-lp-table table");
  await expect(table).toBeVisible();
  await expect(page.getByLabel("Column 1 heading")).toBeFocused();
  await expect(editor).not.toContainText("|");
  // A heading starts empty and says what goes in it; nothing has to be cleared first.
  await expect(table.locator("th")).toHaveText(["", ""]);

  await page.keyboard.type("Target");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Notes");
  await page.keyboard.press("Tab");
  await page.keyboard.type("app.example.com");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Production");
  // Tab in the last cell starts a new row.
  await page.keyboard.press("Tab");
  await page.keyboard.type("api.example.com");
  await expect(page.getByLabel("Row 2, column 1")).toBeFocused();
  await expect(table.locator("tr")).toHaveCount(3);
  await expect(editor).not.toContainText("|");

  // Undo works from inside a cell and takes back what was typed there, not one letter of
  // it; the caret stays in the table. Escape goes back to the text below.
  await page.keyboard.press("Control+z");
  await expect(page.getByLabel("Row 2, column 1")).toHaveText("");
  await expect(page.getByLabel("Row 1, column 2")).toHaveText("Production");
  await expect(page.getByLabel("Row 2, column 1")).toBeFocused();
  await page.keyboard.press("Control+Shift+z");
  await expect(page.getByLabel("Row 2, column 1")).toHaveText("api.example.com");
  await page.keyboard.press("Escape");
  await page.keyboard.type("Out of scope: third-party services.");
  await expect(table.locator("tr")).toHaveCount(3);
  await expect(
    editor.locator(".cm-line", { hasText: "Out of scope: third-party services." }),
  ).toBeVisible();

  await page.getByLabel("Row 2, column 2").click();
  await page.getByRole("button", { name: "Add column" }).click();
  await page.keyboard.type("Owner");
  await expect(table.locator("th")).toHaveText(["Target", "Notes", "Owner"]);
  await page.getByLabel("Row 2, column 1").click();
  await page.getByRole("button", { name: "Delete row" }).click();
  await expect(table.locator("tr")).toHaveCount(2);

  // What is saved is an ordinary Markdown table, and it comes back the same after a reload.
  await expect
    .poll(() => storedBodies(page))
    .toContain(
      "| Target | Notes | Owner |\n| --- | --- | --- |\n| app.example.com | Production |  |\n\n",
    );
  await page.reload();
  const saved = page.locator("article .cm-lp-table table");
  await expect(saved.locator("th")).toHaveText(["Target", "Notes", "Owner"]);
  await expect(saved.locator("td")).toHaveText(["app.example.com", "Production", ""]);
});

test("a table cell shows its Markdown as the text around it does, and the PDF prints it", async ({
  page,
}) => {
  await newProject(page);
  await blankFinding(page, "Tables with code");
  const editor = page.locator("article .cm-content");
  await editor.locator(".cm-line", { hasText: "What is wrong and where" }).click();
  await slash(page, "table");
  for (const text of [
    "Request",
    "Note",
    "`GET /api/users/{id}`",
    "**Any** [user](https://example.com)",
    "`a|b`",
    "*any* ~~one~~",
  ]) {
    await page.keyboard.type(text);
    await page.keyboard.press("Tab");
  }
  await page.keyboard.press("Escape");

  // Away from the caret a cell reads as rendered Markdown: code, bold, a link, no marks.
  const code = page.getByLabel("Row 1, column 1");
  // Read as shown: the marks are still in the cell, hidden.
  const shown = { useInnerText: true };
  await expect(code.locator(".cm-lp-code")).toHaveText("GET /api/users/{id}", shown);
  await expect(code).toHaveJSProperty("innerText", "GET /api/users/{id}");
  const note = page.getByLabel("Row 1, column 2");
  await expect(note.locator(".cm-lp-strong")).toHaveText("Any", shown);
  await expect(note.locator(".cm-lp-link")).toHaveText("user", shown);
  await expect(note).toHaveJSProperty("innerText", "Any user");
  await expect(page.getByLabel("Row 2, column 1").locator(".cm-lp-code")).toHaveText("a|b", shown);
  await expect(page.getByLabel("Row 2, column 2").locator(".cm-lp-em")).toHaveText("any", shown);

  // The cell with the caret shows its Markdown, to be edited exactly.
  await code.click();
  await expect(code).toHaveJSProperty("innerText", "`GET /api/users/{id}`");
  await page.keyboard.press("End");
  await page.keyboard.type(" `200`");
  await page.keyboard.press("Escape");
  await expect(code.locator(".cm-lp-code")).toHaveText(["GET /api/users/{id}", "200"], shown);

  // Underneath it is GFM: the pipe in code is escaped, so the table keeps two columns.
  await expect
    .poll(() => storedBodies(page))
    .toContain(
      "| `GET /api/users/{id}` `200` | **Any** [user](https://example.com) |\n| `a\\|b` | *any* ~~one~~ |",
    );

  const path = await downloadPdf(page);
  const { text } = await pdfText(path);
  expect(text).toContain("GET /api/users/{id}");
  expect(text).toContain("a|b");
  expect(text).not.toContain("`");
  expect(text).not.toContain("a\\|b");
  // Code in a cell is sized from the cell's text, a little smaller since mono runs wide.
  const runs = await pdfRuns(path);
  const cell = runs.find((r) => r.text.includes("/api/users/{id}"));
  const cellText = runs.find((r) => r.text.includes("Any"));
  expect(cell?.size).toBeLessThan(cellText?.size ?? 0);
});

test("an edit made just before the page reloads is kept", async ({ page }) => {
  await newProject(page);
  await blankFinding(page, "First title");
  await expect.poll(() => storedTitles(page)).toContain("First title");
  // Well inside the moment the app waits before it saves.
  await page.getByLabel("Title").fill("Renamed just before reloading");
  await page.reload();
  await expect(page.getByLabel("Title")).toHaveValue("Renamed just before reloading");
});

test("each heading level prints smaller than the one above it", async ({ page }) => {
  await newProject(page);
  await blankFinding(page, "Heading levels");
  const editor = page.locator("article .cm-content");
  await editor.locator(".cm-line", { hasText: "What is wrong and where" }).click();
  for (const [mark, name] of [
    ["#", "Level one"],
    ["###", "Level three"],
    ["####", "Level four"],
    ["#####", "Level five"],
  ] as const) {
    await page.keyboard.type(`${mark} ${name}`);
    await page.keyboard.press("Enter");
    await page.keyboard.type(`Text under ${name.toLowerCase()}.`);
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
  }

  const runs = await pdfRuns(await downloadPdf(page));
  // The largest run of a text: a finding's title is in the contents and the overview too.
  // A letter-spaced label reads back with a space between its letters.
  const bare = (text: string) => text.replace(/\s/g, "").toLowerCase();
  const size = (text: string) => {
    const found = runs.filter((r) => bare(r.text) === bare(text));
    expect(found.length, `"${text}" in the PDF`).toBeGreaterThan(0);
    return Math.max(...found.map((r) => r.size));
  };
  // The finding's title, its section, then each level a write-up can use, and the body.
  const sizes = [
    size("Heading levels"),
    size("Description"),
    size("Level one"),
    size("Level three"),
    size("Level four"),
    size("Level five"),
  ];
  for (let i = 1; i < sizes.length; i++) {
    expect(sizes[i], `step ${i} of ${sizes.join(" > ")}`).toBeLessThan(sizes[i - 1] ?? 0);
  }
  // The deepest headings are labels, smaller than the text they head.
  expect(size("Level five")).toBeLessThan(size("Text under level five."));
  expect(size("Level four")).toBe(size("Text under level four."));
});

test("a code block names its language and lets you change it", async ({ page }) => {
  await newProject(page);
  await blankFinding(page, "Code blocks");
  const editor = page.locator("article .cm-content");
  await editor.locator(".cm-line").nth(2).click();
  await slash(page, "python");
  await page.keyboard.type("print(1)");
  await expect(page.getByRole("button", { name: "Code language: Python" })).toBeVisible();

  await page.getByRole("button", { name: "Code language: Python" }).click();
  await expect(page.getByRole("option", { name: "Python" })).toBeVisible();
  await page.getByLabel("Search languages").fill("bas");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Code language: Bash" })).toBeVisible();

  // Away from the block the fences are hidden and the name stays on it.
  await page.getByLabel("Title", { exact: true }).click();
  await expect(editor).not.toContainText("```");
  await expect(editor.locator(".cm-lp-open")).toContainText("Bash");

  // A block typed by hand without a language is plain text until one is picked.
  await editor.locator(".cm-line", { hasText: /^1\./ }).click();
  await page.keyboard.press("End");
  await page.keyboard.type(" Run it:");
  await page.keyboard.press("Enter");
  await page.keyboard.type("```");
  await page.getByRole("button", { name: "Code language: Plain text" }).click();
  await page.getByRole("option", { name: "JSON" }).click();
  await expect(page.getByRole("button", { name: "Code language: JSON" })).toBeVisible();
});

/** Pastes as a browser does after copying from a web page: HTML, with plain text beside it. */
async function paste(page: Page, html: string, text: string) {
  await page.locator("article .cm-content").evaluate(
    (content, clip) => {
      const data = new DataTransfer();
      data.setData("text/html", clip.html);
      data.setData("text/plain", clip.text);
      content.dispatchEvent(
        new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }),
      );
    },
    { html, text },
  );
}

test("text copied from a web page keeps its code, bold, links and lists", async ({ page }) => {
  await newProject(page);
  await blankFinding(page, "Host header injection");
  const editor = page.locator("article .cm-content");
  await editor.locator(".cm-line", { hasText: "What is wrong and where" }).click();

  // As copied from a chat answer: the header names are inline code.
  await paste(
    page,
    "<p>The server takes the <code>X-Forwarded-Host</code> header provided by the user and blindly copies it into the <code>Link</code> response headers (used for SEO/hreflang). By sending a custom header, an attacker can make the website tell search engines that its official domain is a <strong>malicious site</strong>. (Additionally, 12 URLs in <code>sitemap.xml</code> are dead and return 404).</p>" +
      "<h2>Proof</h2>" +
      '<ul><li>See <a href="https://example.com/advisory">the advisory</a></li><li>Retested on <em>staging</em></li></ul>' +
      '<pre><code class="language-http">GET / HTTP/1.1\nX-Forwarded-Host: evil.example\n</code></pre>',
    "The server takes the X-Forwarded-Host header provided by the user and blindly copies it into the Link response headers (used for SEO/hreflang). By sending a custom header, an attacker can make the website tell search engines that its official domain is a malicious site. (Additionally, 12 URLs in sitemap.xml are dead and return 404).\nProof\nSee the advisory\nRetested on staging\nGET / HTTP/1.1\nX-Forwarded-Host: evil.example",
  );
  await expect
    .poll(() => storedBodies(page))
    .toContain(
      "The server takes the `X-Forwarded-Host` header provided by the user and blindly copies it into the `Link` response headers",
    );
  const body = await storedBodies(page);
  expect(body).toContain("a **malicious site**.");
  expect(body).toContain("12 URLs in `sitemap.xml` are dead");
  // A pasted heading sits under the section it lands in, not beside it.
  expect(body).toContain("### Proof");
  expect(body).toContain("- See [the advisory](https://example.com/advisory)");
  expect(body).toContain("- Retested on _staging_");
  expect(body).toContain("```http\nGET / HTTP/1.1\nX-Forwarded-Host: evil.example\n```");
  // The editor shows it formatted, not as source.
  await expect(
    editor.locator(".cm-line", { hasText: "header provided by the user" }),
  ).not.toContainText("`");

  // Plain text from a page stays as it was: nothing is escaped.
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await paste(
    page,
    "<p>Run SELECT * FROM users_1 [as admin]</p>",
    "Run SELECT * FROM users_1 [as admin]",
  );
  await expect.poll(() => storedBodies(page)).toContain("Run SELECT * FROM users_1 [as admin]");

  // In a code block, a paste is the text as copied.
  await page.keyboard.press("Enter");
  await slash(page, "code");
  await paste(page, "<p>Use <code>curl</code> <b>now</b></p>", "Use curl now");
  await expect.poll(() => storedBodies(page)).toContain("Use curl now");
});

/** A new finding, with the caret on the empty line under its first heading. */
async function writeUp(page: Page, title: string) {
  await newProject(page);
  await blankFinding(page, title);
  const editor = page.locator("article .cm-content");
  await editor.locator(".cm-line").nth(2).click();
  return editor;
}

async function press(page: Page, key: string, times: number) {
  for (let i = 0; i < times; i++) await page.keyboard.press(key);
}

test("Backspace under a table and Delete above it step into the table and never break it", async ({
  page,
}) => {
  const editor = await writeUp(page, "Table edges");
  await page.keyboard.type("Intro");
  await page.keyboard.press("Enter");
  await slash(page, "table");
  await page.keyboard.type("Host");
  for (const text of ["Port", "app", "443"]) {
    await page.keyboard.press("Tab");
    await page.keyboard.type(text);
  }
  const table = editor.locator(".cm-lp-table table");
  // Escape leaves the caret on the line under the table.
  await page.keyboard.press("Escape");

  // One press goes into the last cell. The presses after it delete what the cell holds
  // and then do nothing: they never reach the Markdown behind the grid.
  await page.keyboard.press("Backspace");
  await expect(page.getByLabel("Row 1, column 2")).toBeFocused();
  await press(page, "Backspace", 6);
  await expect(table.locator("th")).toHaveText(["Host", "Port"]);
  await expect(table.locator("td")).toHaveText(["app", ""]);
  await expect(editor).not.toContainText("|");

  // From the end of the paragraph above, Delete goes into the first cell the same way.
  await editor.locator(".cm-line", { hasText: "Intro" }).click();
  await page.keyboard.press("End");
  await press(page, "Delete", 4);
  await expect(page.getByLabel("Column 1 heading")).toBeFocused();
  await expect(table.locator("th")).toHaveText(["t", "Port"]);
  await expect(editor.locator(".cm-line", { hasText: "Intro" })).toBeVisible();
  await expect(editor).not.toContainText("|");

  // Text typed under the table is a paragraph of its own, not one more row.
  await page.keyboard.press("Escape");
  await page.keyboard.type("After the table.");
  await expect(table.locator("tr")).toHaveCount(2);
  await expect.poll(() => storedBodies(page)).toContain("| app |  |\n\nAfter the table.\n\n");
});

test("an empty row goes with one Backspace, an empty table with one more, and undo brings each back", async ({
  page,
}) => {
  const editor = await writeUp(page, "Empty rows");
  await slash(page, "table");
  const table = editor.locator(".cm-lp-table table");
  await page.keyboard.type("Host");
  await press(page, "Tab", 2);
  await expect(page.getByLabel("Row 1, column 1")).toBeFocused();

  await page.keyboard.press("Backspace");
  await expect(table.locator("tr")).toHaveCount(1);
  await expect(page.getByLabel("Column 1 heading")).toBeFocused();
  // Undo puts the row back and the caret stays in the table.
  await page.keyboard.press("Control+z");
  await expect(table.locator("tr")).toHaveCount(2);
  await expect(table.locator(":focus")).toHaveCount(1);

  // With nothing left in any cell, the next press takes the whole table away.
  await page.getByLabel("Column 1 heading").click();
  await page.keyboard.press("End");
  await press(page, "Backspace", 4);
  await expect(table.locator("th")).toHaveText(["", ""]);
  await page.keyboard.press("Backspace");
  await expect(table).toHaveCount(0);
  await expect(editor).not.toContainText("|");
  await page.keyboard.press("Control+z");
  await expect(table.locator("tr")).toHaveCount(2);
  await expect(table.locator(":focus")).toHaveCount(1);
});

test("Backspace after a code block steps into the code, and an empty block goes whole", async ({
  page,
}) => {
  const editor = await writeUp(page, "Code edges");
  await page.keyboard.type("```");
  await page.keyboard.press("Enter");
  await page.keyboard.type("echo hi");
  await page.keyboard.press("Enter");
  await page.keyboard.type("```");
  await page.keyboard.press("Enter");
  await page.keyboard.type("After the block.");
  const code = editor.locator(".cm-lp-codeline");
  const after = editor.locator(".cm-line:not(.cm-lp-codeline)", { hasText: "After the block." });

  // The line is not joined onto the closing fence: the caret lands at the end of the code.
  await page.keyboard.press("Home");
  await page.keyboard.press("Backspace");
  await page.keyboard.type("!");
  await expect(code.filter({ hasText: "echo hi!" })).toHaveCount(1);
  await expect(code).toHaveCount(3);
  await expect(after).toBeVisible();

  // A block with no code in it is removed in one press, fences and all.
  await after.click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await slash(page, "python");
  await expect(code).toHaveCount(6);
  await page.keyboard.press("Backspace");
  await expect(code).toHaveCount(3);
  await expect(editor).not.toContainText("```");
  await page.keyboard.press("Control+z");
  await expect(code).toHaveCount(6);
});

test("an image stays in sight while its line is edited, and one Backspace removes it whole", async ({
  page,
}) => {
  const editor = await writeUp(page, "Image edges");
  await editor.evaluate(async (target) => {
    const canvas = document.createElement("canvas");
    canvas.width = 40;
    canvas.height = 30;
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!png) throw new Error("No image");
    const data = new DataTransfer();
    data.items.add(new File([png], "login.png", { type: "image/png" }));
    target.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }),
    );
  });
  const image = editor.locator(".cm-lp-image img");
  await expect(image).toHaveJSProperty("naturalWidth", 40);
  // The caret is on the image's line: the Markdown shows, and so does the picture.
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("End");
  await expect(editor).toContainText("![](asset:");
  await expect(image).toHaveJSProperty("naturalWidth", 40);

  await page.keyboard.press("Backspace");
  await expect(editor.locator(".cm-lp-image")).toHaveCount(0);
  await expect(editor).not.toContainText("asset:");
  await page.keyboard.press("Control+z");
  await expect(image).toHaveJSProperty("naturalWidth", 40);
});

test("Backspace at the start of a heading makes it a paragraph in one press", async ({ page }) => {
  await newProject(page);
  await blankFinding(page, "Heading edges");
  const editor = page.locator("article .cm-content");
  const heading = editor.locator(".cm-lp-h2", { hasText: "Impact" });
  await heading.click();
  await page.keyboard.press("End");
  await press(page, "ArrowLeft", "Impact".length);
  await page.keyboard.press("Backspace");
  await expect(heading).toHaveCount(0);
  await expect(editor.locator(".cm-line", { hasText: /^Impact$/ })).toBeVisible();
});

test("Enter on an empty list item or quote line ends it, and the text after is not part of it", async ({
  page,
}) => {
  await writeUp(page, "List edges");
  await page.keyboard.type("- one");
  await page.keyboard.press("Enter");
  await page.keyboard.type("two");
  await press(page, "Enter", 2);
  await page.keyboard.type("After the list.");
  await page.keyboard.press("Enter");
  await page.keyboard.type("> quoted");
  await press(page, "Enter", 2);
  await page.keyboard.type("After the quote.");
  // A blank line parts them: without it Markdown reads the text as more of the item or quote.
  const saved = expect.poll(() => storedBodies(page));
  await saved.toContain("- one\n- two\n\nAfter the list.\n> quoted\n\nAfter the quote.");
});

test("Replace all reaches the text in a table as well as the text around it", async ({ page }) => {
  const editor = await writeUp(page, "Replace");
  await page.keyboard.type("staging host");
  await page.keyboard.press("Enter");
  await slash(page, "table");
  await page.keyboard.type("staging");
  await page.keyboard.press("Escape");
  await editor.locator(".cm-line", { hasText: "staging host" }).click();
  await page.keyboard.press("Control+f");
  const search = page.locator(".cm-search");
  await search.locator("input[name=search]").fill("staging");
  await search.locator("input[name=replace]").fill("production");
  await search.locator("button[name=replaceAll]").click();
  await expect(editor.locator(".cm-line", { hasText: "production host" })).toBeVisible();
  await expect(page.getByLabel("Column 1 heading")).toHaveText("production");
});
