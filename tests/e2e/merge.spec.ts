import type { Page } from "@playwright/test";
import { type Agent, type Computer, expect, projectId, test } from "./local";

const nav = (page: Page) => page.locator("#project-nav");
const title = (page: Page) => page.getByLabel("Title", { exact: true });
const writeUp = (page: Page) => page.getByRole("main").locator(".cm-content").first();
const saved = (page: Page) =>
  expect(nav(page).getByRole("status")).toHaveText("Saved on this computer");
const bodyOf = async (computer: Computer) => (await computer.stored())[0]?.body ?? "";

/** A finding by an agent, open in the tab of a tester who has clicked there: the tab stays with them. */
async function shared(page: Page, computer: Computer) {
  const agent = await computer.agent();
  const { data } = await agent.call("create_project", { name: "Shop test" });
  const project_id = projectId(data);
  await agent.call("add_finding", { project_id, title: "Shared", rating: "Low" });
  await page.goto(await computer.newTab());
  await page.getByRole("link", { name: "Shop test", exact: true }).click();
  await nav(page)
    .getByRole("link", { name: /Shared/ })
    .click();
  await expect(title(page)).toHaveValue("Shared");
  const write = (section: string, text: string, by: Agent = agent) =>
    by.call("write_section", { project_id, finding_id: "F-001", section, text });
  return { agent, write };
}

/** Puts the cursor on the empty line under a heading of an untouched finding. */
async function into(page: Page, heading: string) {
  await writeUp(page).locator(".cm-line", { hasText: heading }).first().click();
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
}

test("typing without a pause and three sections from an agent are all kept", async ({
  page,
  computer,
}) => {
  const { write } = await shared(page, computer);
  await into(page, "Description");
  const words = Array.from({ length: 60 }, (_, i) => `word${i}`).join(" ");
  await Promise.all([
    page.keyboard.type(words, { delay: 12 }),
    (async () => {
      for (const section of ["Impact", "Remediation", "References"]) {
        expect((await write(section, `The agent's ${section}.`)).isError).toBe(false);
      }
    })(),
  ]);
  await saved(page);
  for (const text of [words, ...["Impact", "Remediation", "References"].map((s) => `s ${s}.`)]) {
    await expect.poll(() => bodyOf(computer)).toContain(text);
    await expect(writeUp(page)).toContainText(text);
  }
  // Undo takes back what was typed, and nothing of the agent's.
  for (let i = 0; i < 5; i++) await page.keyboard.press("Control+z");
  await expect(writeUp(page)).not.toContainText("word59");
  await expect(writeUp(page)).toContainText("The agent's Impact.");
});

test("what was typed while the server was gone joins what an agent wrote meanwhile", async ({
  page,
  computer,
}) => {
  const { write } = await shared(page, computer);
  await computer.kill();
  await into(page, "Description");
  await page.keyboard.type("Typed while it was gone.");
  await title(page).fill("Renamed while it was gone");
  await expect(nav(page).getByRole("status")).toHaveText("Not saved");

  // The agent's call starts it again, and is stored before the tab has saved.
  await write("Impact", "The agent's.");
  await saved(page);
  await expect.poll(() => bodyOf(computer)).toContain("Typed while it was gone.");
  expect(await bodyOf(computer)).toContain("The agent's.");
  expect((await computer.stored())[0]?.title).toBe("Renamed while it was gone");
  await expect(writeUp(page)).toContainText("The agent's.");
});

test("an edit that a reload cut off joins what an agent wrote meanwhile", async ({
  page,
  computer,
}) => {
  const { write } = await shared(page, computer);
  await page.route("**/api/saveEdits", (route) => route.abort());
  await into(page, "Description");
  await page.keyboard.type("Cut off.");
  await expect(nav(page).getByRole("status")).toHaveText("Not saved");
  await write("Impact", "The agent's.");
  expect(await bodyOf(computer)).not.toContain("Cut off.");
  await page.unroute("**/api/saveEdits");
  await page.reload();
  await expect(writeUp(page)).toContainText("Cut off.");
  await expect(writeUp(page)).toContainText("The agent's.");
  expect(await bodyOf(computer)).toContain("Cut off.");
  expect(await bodyOf(computer)).toContain("The agent's.");
});

test("in one section the tester's text stands, and the agent's next call says so", async ({
  page,
  computer,
}) => {
  const { write } = await shared(page, computer);
  await into(page, "Impact");
  const words = Array.from({ length: 30 }, (_, i) => `mine${i}`).join(" ");
  await Promise.all([
    page.keyboard.type(words, { delay: 12 }),
    write("Impact", "The agent's.").then((r) => expect(r.isError).toBe(false)),
  ]);
  await saved(page);
  await expect.poll(() => bodyOf(computer)).toContain(words);
  expect(await bodyOf(computer)).not.toContain("The agent's.");

  const next = await write("Remediation", "Fix it.");
  expect(next.text).toContain("has changed since your last call: Impact.");
  expect(next.data).toMatchObject({ changed_by_others: ["Impact"] });
  // Told once.
  expect((await write("References", "- One")).data).toMatchObject({ changed_by_others: [] });
});

test("text that arrives leaves the selection, its place on screen and Undo alone", async ({
  page,
  computer,
}) => {
  const { write } = await shared(page, computer);
  const long = (what: string) => `${what} is a sentence that goes on for a while. `.repeat(30);
  await write("Description", long("Before"));
  await write("Steps to reproduce", long("Around"));
  await expect(writeUp(page)).toContainText("Around");
  await into(page, "Remediation");
  await page.keyboard.type("Select me here.");
  await saved(page);
  for (let i = 0; i < 5; i++) await page.keyboard.press("Shift+ArrowLeft");
  const place = () =>
    page.evaluate(() => {
      const selection = getSelection();
      const box = selection?.getRangeAt(0).getBoundingClientRect();
      return { text: selection?.toString(), top: Math.round(box?.top ?? -1) };
    });
  const before = await place();
  expect(before.text).toBe("here.");

  // Above it, and below it, in one go.
  await Promise.all([write("Impact", long("Above")), write("References", long("Below"))]);
  const moved: number[] = [];
  await expect
    .poll(async () => {
      const now = await place();
      expect(now.text).toBe("here.");
      moved.push(Math.abs(now.top - before.top));
      return page.locator(".cm-agent-caret").count();
    })
    .toBe(0);
  await expect(writeUp(page)).toContainText("Above");
  await expect(writeUp(page)).toContainText("Below");
  await expect.poll(place).toEqual(before);
  expect(Math.max(...moved)).toBeLessThanOrEqual(2);

  await page.keyboard.type("now.");
  await expect(writeUp(page)).toContainText("Select me now.");
  await page.keyboard.press("Control+z");
  await expect(writeUp(page)).toContainText("Select me here.");
  await expect(writeUp(page)).toContainText("Above");
});

test("an asset that is being typed stays as it is while an agent writes", async ({
  page,
  computer,
}) => {
  const { write } = await shared(page, computer);
  const asset = (n: number) => page.getByLabel(`Affected asset ${n}`);
  const assets = async () => (await computer.stored())[0]?.assets;
  await asset(1).fill("https://a.example");
  await page.getByRole("button", { name: "Add asset" }).click();
  await saved(page);
  await write("Impact", "The agent's.");
  await expect(writeUp(page)).toContainText("The agent's.");
  await expect(asset(2)).toBeFocused();
  await page.keyboard.type("https://b.example/a ");
  await expect.poll(assets).toEqual(["https://a.example", "https://b.example/a"]);
  await saved(page);
  await write("References", "- One");
  await expect(writeUp(page)).toContainText("One");
  await page.keyboard.type("page");
  await expect.poll(assets).toEqual(["https://a.example", "https://b.example/a page"]);
});

test("two tabs and an agent in one finding keep the text of all three", async ({
  page,
  context,
  computer,
}) => {
  const { write } = await shared(page, computer);
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(title(other)).toHaveValue("Shared");
  await into(page, "Description");
  await into(other, "Remediation");
  await Promise.all([
    page.keyboard.type("Typed in the first tab, for a while.", { delay: 20 }),
    other.keyboard.type("Typed in the second tab, for a while.", { delay: 20 }),
    write("Impact", "The agent's."),
  ]);
  for (const text of [
    "in the first tab, for a while.",
    "in the second tab, for a while.",
    "agent's.",
  ]) {
    await expect.poll(() => bodyOf(computer)).toContain(text);
    await expect(writeUp(page)).toContainText(text);
    await expect(writeUp(other)).toContainText(text);
  }
});

test("a key pressed just as an agent's text arrives removes nothing of it", async ({
  page,
  computer,
}) => {
  await page.addInitScript(() => {
    const real = window.fetch;
    window.fetch = async (...asked) => {
      const answer = await real(...asked);
      if ("pressKey" in window && String(asked[0]).endsWith("/listFindings")) {
        const read = answer.json.bind(answer);
        answer.json = async () => {
          const findings = await read();
          setTimeout(() => document.execCommand("insertText", false, "x"));
          return findings;
        };
      }
      return answer;
    };
  });
  const { write } = await shared(page, computer);
  await into(page, "Description");
  await page.keyboard.type("start");
  await saved(page);
  await page.evaluate(() => Object.assign(window, { pressKey: true }));
  const sections = ["Impact", "Remediation", "References"];
  for (const [i, section] of sections.entries()) {
    await write(section, `The agent's ${section}.`);
    await expect.poll(() => bodyOf(computer)).toContain(`start${"x".repeat(i + 1)}`);
  }
  const body = await bodyOf(computer);
  for (const section of sections) expect(body).toContain(`The agent's ${section}.`);
});

test("text taken out while its save is under way stays out", async ({ page, computer }) => {
  await shared(page, computer);
  await into(page, "Description");
  let answer = () => {};
  const held = new Promise<void>((resolve) => {
    answer = resolve;
  });
  await page.route(
    "**/api/saveEdits",
    async (route) => {
      const response = await route.fetch();
      await held;
      await route.fulfill({ response });
    },
    { times: 1 },
  );
  await page.keyboard.type("password hunter2");
  await expect.poll(() => bodyOf(computer)).toContain("hunter2");
  await page.keyboard.press("Shift+Home");
  await page.keyboard.press("Delete");
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  answer();
  await expect.poll(() => bodyOf(computer)).not.toContain("hunter2");
  await saved(page);
  await expect(writeUp(page)).not.toContainText("hunter2");
  expect(await bodyOf(computer)).not.toContain("hunter2");
});
