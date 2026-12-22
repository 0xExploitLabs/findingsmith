import { describe, expect, it } from "vitest";
import { createProject } from "../src/domain/factories";
import { splitSections } from "../src/markdown/sections";
import { draftFinding, draftProject, projectInput } from "./draft";

const base = { title: "SQL injection in search", severity: "High" as const };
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

describe("a finding an agent writes", () => {
  it("has its text in the sections a finding starts with, and more after them", () => {
    const draft = draftFinding({
      ...base,
      description: "It breaks.",
      steps_to_reproduce: "1. Send `'`.",
      remediation: "Bind it.",
      other_sections: [{ heading: "## Proof of concept", text: "```http\nGET /\n```" }],
    });
    expect(sections(draft.body)).toEqual({
      Description: "It breaks.",
      "Steps to reproduce": "1. Send `'`.",
      Remediation: "Bind it.",
      "Proof of concept": "```http\nGET /\n```",
    });
  });

  it("is refused when a code block left open would swallow the sections after it", () => {
    expect(() => draftFinding({ ...base, description: "```\nGET /", impact: "Bad." })).toThrow(
      "description has a code block that is not closed",
    );
    expect(() =>
      draftFinding({ ...base, other_sections: [{ heading: "Notes", text: "~~~\nx" }] }),
    ).toThrow("Notes has a code block that is not closed");
  });

  it("is scored by its vector, and refused with the parser's words when it is not one", () => {
    const vector = "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H";
    expect(draftFinding({ title: "x", cvss: ` ${vector} ` }).cvss).toBe(vector);
    expect(() => draftFinding({ title: "x", cvss: "CVSS:3.1/AV:N" })).toThrow(
      "Missing AC, PR, UI, S, C, I, A.",
    );
    expect(() => draftFinding({ title: "x", cvss: "High" })).toThrow("must start with");
  });

  it("without a vector takes the severity given, and needs one of the two", () => {
    expect(draftFinding(base)).toMatchObject({
      cvss: "",
      manualSeverity: "High",
    });
    expect(() => draftFinding({ title: "x" })).toThrow("Give cvss, or severity");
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
