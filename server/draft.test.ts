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
      'text has the heading "## More"',
    );
    const code = "```md\n## In code\n```\n\n### Smaller";
    expect(draftSection({ section: "Impact", text: code }).text).toBe(code);
  });
});
