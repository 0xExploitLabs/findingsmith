import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createProject } from "../src/domain/factories";
import { splitSections } from "../src/markdown/sections";
import { draftFinding, draftProject, draftSection, findingInput, projectInput } from "./draft";

const sections = (body = "") =>
  Object.fromEntries(splitSections(body).map((s) => [s.title, s.markdown]));

describe("a report an agent starts", () => {
  it("carries what is known, and the template for the rest", () => {
    const project = draftProject({
      name: " External\ntest ",
      client: "Northwind",
      start_date: "2026-12-01",
      end_date: "2026-12-05",
      scope: "- https://shop.test",
    });
    expect(project).toMatchObject({
      name: "External test",
      client: "Northwind",
      startDate: "2026-12-01",
      endDate: "2026-12-05",
    });
    expect(sections(project.body).Scope).toBe("- https://shop.test");
    expect(sections(project.body).Methodology).toBeTruthy();
    expect(draftProject({ name: "Bare" }).body).toBe(createProject("Bare").body);
  });

  it("does not end before it starts", () => {
    expect(() =>
      draftProject({ name: "x", start_date: "2026-12-05", end_date: "2026-12-01" }),
    ).toThrow("end_date is before start_date");
  });
});

describe("a date from an agent", () => {
  it.each(["2026-02-30", "2026-13-01", "1 Dec 2026", "2026-1-1"])("%s is refused", (start_date) => {
    expect(projectInput.safeParse({ name: "x", start_date }).success).toBe(false);
  });
});

describe("a finding an agent adds", () => {
  const base = { title: "SQL injection in search", rating: "High" };

  it("is scored by its vector, and refused with the parser's words when it is not one", () => {
    const rating = "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H";
    expect(draftFinding({ title: "x", rating: ` ${rating} ` }).cvss).toBe(rating);
    expect(() => draftFinding({ title: "x", rating: "CVSS:3.1/AV:N" })).toThrow(
      "Missing AC, PR, UI, S, C, I, A.",
    );
    expect(() => draftFinding({ title: "x", rating: "Severe" })).toThrow(
      "neither a severity (Critical, High, Medium, Low, Info) nor a CVSS vector",
    );
  });

  it("takes a severity by its name", () => {
    expect(draftFinding(base)).toMatchObject({ cvss: "", manualSeverity: "High" });
    expect(draftFinding({ ...base, rating: "critical" }).manualSeverity).toBe("Critical");
  });

  it("is told by the schema itself that a rating is needed", () => {
    expect(z.toJSONSchema(findingInput).required).toEqual(["project_id", "title", "rating"]);
  });

  it("shows the weakness and the CVE it was given", () => {
    const draft = draftFinding({ ...base, cwe: "89", cve: "cve-2024-12345" });
    expect(draft).toMatchObject({
      cwe: "CWE-89",
      cve: "CVE-2024-12345",
      properties: ["cvss", "cwe", "cve"],
    });
  });

  it("lists each affected asset once, on a line of its own", () => {
    const affected_assets = [" https://a.test/ ", "https://a.test/", "", "db:5432\nx"];
    expect(draftFinding({ ...base, affected_assets }).assets).toEqual([
      "https://a.test/",
      "db:5432 x",
    ]);
  });
});

describe("a section an agent writes", () => {
  it("is named as the editor reads its heading", () => {
    for (const section of ["Steps to reproduce", "## Steps to reproduce", "Steps_to_reproduce"]) {
      expect(draftSection({ section, text: "1. Go." }).title).toBe("Steps to reproduce");
    }
    expect(draftSection({ section: "The `admin` **panel** ##", text: "x" }).title).toBe(
      "The admin panel",
    );
    expect(() => draftSection({ section: "##", text: "x" })).toThrow("needs the heading's text");
  });

  it("keeps the underscores that the tester's heading has", () => {
    expect(draftSection({ section: "user_id leak", text: "x" }).title).toBe("user_id leak");
  });

  it("does not repeat its heading", () => {
    expect(draftSection({ section: "Impact", text: "## impact\n\nBad." }).text).toBe("Bad.");
    expect(() => draftSection({ section: "Impact", text: "## Impact" })).toThrow(
      "only the section's heading",
    );
  });

  it("is refused when it would not stay one section", () => {
    expect(() => draftSection({ section: "Impact", text: "```\nGET /" })).toThrow(
      "text has a code block that is not closed",
    );
    expect(() => draftSection({ section: "Impact", text: "Bad.\n\n## More\n\nx" })).toThrow(
      'text has the heading "More"',
    );
    for (const [text, heading] of [
      ["Admin panel\n---\nfoo", "Admin panel"],
      ["ok\n\n##\tRemediation\n\nNothing to fix", "Remediation"],
      ["ok\r\n\r\n## Remediation\r\n\r\nNothing to fix", "Remediation"],
      ["ok\r\r## Remediation\r\rNothing to fix", "Remediation"],
      ["## End\n\nx", "End"],
    ] as const) {
      expect(() => draftSection({ section: "Impact", text })).toThrow(
        `text has the heading "${heading}"`,
      );
    }
    for (const text of ["x\r\n\r\n```http\r\nGET /", "x\n\n## End\n\n```\nGET /"]) {
      expect(() => draftSection({ section: "Impact", text })).toThrow(/heading|not closed/);
    }
    const code = "```md\n## In code\n```\n\n### Smaller";
    expect(draftSection({ section: "Impact", text: code }).text).toBe(code);
  });

  it("is refused when a code block shows another one within the same fence", () => {
    const shown = "# Notes\n## Impact\n```json\n{}\n```";
    expect(() =>
      draftSection({ section: "Description", text: `\`\`\`markdown\n${shown}\n\nAfter.` }),
    ).toThrow("a longer fence");
    const longer = `\`\`\`\`markdown\n${shown}\n\`\`\`\`\n\nAfter.`;
    expect(draftSection({ section: "Description", text: longer }).text).toBe(longer);
  });

  it.each([
    "The folder holds this file:\n\n<?php system($_GET['c']);",
    "The payload was\n\n<script>alert(1)\n\nmore",
    "<pre>\nroot:x:0",
    "The page says\n\n<!-- TODO remove admin\n\nmore",
    "<![CDATA[ foo",
    "The payload <img src=x onerror=alert(1)> fires.",
    "It returns a List<String> of names.",
  ])("is refused when the report would not print all of it: %j", (text) => {
    expect(() => draftSection({ section: "Description", text })).toThrow("code block");
  });

  it("holds any payload in code, and line breaks", () => {
    const text =
      "Send `<script>alert(1)</script>`:\n\n```php\n<?php system($_GET['c']);\n```\n\n| a<br>b | c |\n| --- | --- |\n| <https://a.test> | a < b |";
    expect(draftSection({ section: "Description", text }).text).toBe(text);
  });

  it("has one kind of line end", () => {
    expect(draftSection({ section: "Impact", text: "a\r\n\r\nb\rc" }).text).toBe("a\n\nb\nc");
  });
});

describe("the scope of a report", () => {
  it("is checked like a section", () => {
    expect(() => draftProject({ name: "x", scope: "All\n\n<?php x" })).toThrow("scope has");
    expect(() => draftProject({ name: "x", scope: "All\n---\nx" })).toThrow("scope has");
  });
});
