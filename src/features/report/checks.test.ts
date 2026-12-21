import { describe, expect, it } from "vitest";
import { createFinding, createProject } from "../../domain/factories";
import type { Finding, Project } from "../../domain/types";
import { reportChecks } from "./checks";

const IMAGE = "0b8e5c4a-6a0e-4a43-9a1f-3f7d2a1c9e10";

function readyProject(): Project {
  return {
    ...createProject("External web application test"),
    client: "Northwind Traders",
    preparedBy: "Kestrel Security",
    startDate: "2026-03-02",
    endDate: "2026-03-13",
    body: [
      "## Executive summary",
      "",
      "Two findings need attention before the next release.",
      "",
      "## Scope",
      "",
      "| Target | Notes |",
      "| --- | --- |",
      "| https://shop.northwind.example | Production shop |",
    ].join("\n"),
  };
}

function readyFinding(project: Project, patch: Partial<Finding> = {}): Finding {
  return {
    ...createFinding(project.id, { number: 1 }),
    title: "SQL injection in the login form",
    cvss: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H",
    assets: ["https://shop.northwind.example/login"],
    body: "## Description\n\nThe query joins user input.\n\n## Remediation\n\nUse parameterised queries.",
    ...patch,
  };
}

const refsOf = (findings: Finding[]) => new Map(findings.map((f) => [f.id, `F-00${f.number}`]));
const open = (project: Project, findings: Finding[], missing?: Set<string>) =>
  reportChecks(project, findings, refsOf(findings), missing).filter((c) => !c.ok);

describe("the report's checks", () => {
  it("list what a new project lacks, each linked to the field or section that fixes it", () => {
    const project = createProject("External web application test");
    const checks = open(project, []);
    expect(checks.map((c) => c.label)).toEqual([
      "Client is not set",
      "Prepared by is not set",
      "Testing period is not set",
      "Executive summary is not written",
      "Scope still holds example text",
    ]);
    expect(checks.every((c) => c.link === `#/p/${project.id}/details`)).toBe(true);
    expect(checks[0]?.focus).toEqual({ doc: `details:${project.id}`, target: { field: "client" } });
    expect(checks[3]?.focus?.target).toEqual({ section: "Executive summary" });
    expect(checks[4]?.quote).toBe("https://app.example.com | Production web application");
  });

  it("are all passed for a finished report, which then has nothing to review", () => {
    const project = readyProject();
    const all = reportChecks(project, [readyFinding(project)], refsOf([]));
    expect(all.filter((c) => !c.ok)).toEqual([]);
    expect(all.map((c) => c.label)).toEqual(
      expect.arrayContaining(["Client is set", "Scope is written", "The finding is complete"]),
    );
  });

  it("say what each finding lacks in one line and go to the first thing missing", () => {
    const project = readyProject();
    const finding = readyFinding(project, { title: "", assets: [] });
    const [check] = open(project, [finding]);
    expect(check?.label).toBe("F-001 needs a title and affected assets");
    expect(check?.link).toBe(`#/p/${project.id}/f/${finding.id}`);
    expect(check?.focus).toEqual({ doc: finding.id, target: { field: "title" } });
  });

  it("quote each line that still holds a TODO or a placeholder, but not code", () => {
    const project = readyProject();
    project.body += "\n\nOut of scope: TBD with the client.";
    const finding = readyFinding(project, {
      body: [
        "## Description",
        "",
        "The token is checked. TODO confirm the expiry with the client.",
        "",
        "```js",
        "// TODO: validate input",
        "```",
        "",
        "Calls `TODO()` in the handler, and [placeholder] text.",
        "",
        "## Remediation",
        "",
        "Lorem ipsum dolor sit amet.",
      ].join("\n"),
    });
    const checks = open(project, [finding]);
    expect(checks.map((c) => [c.label, c.quote])).toEqual([
      ["“TBD” left in Scope", "Out of scope: TBD with the client."],
      ["“TODO” left in F-001", "The token is checked. TODO confirm the expiry with the client."],
      ["“[placeholder]” left in F-001", "Calls `TODO()` in the handler, and [placeholder] text."],
      ["“Lorem ipsum” left in F-001", "Lorem ipsum dolor sit amet."],
    ]);
    expect(checks[1]?.focus?.target).toEqual({
      text: "The token is checked. TODO confirm the expiry with the client.",
    });
  });

  it("ask for a reason when a finding is rated differently from its CVSS score", () => {
    const project = readyProject();
    const finding = readyFinding(project, { override: { severity: "Medium", reason: " " } });
    expect(open(project, [finding]).map((c) => c.label)).toEqual([
      "F-001 needs a reason for its changed severity",
    ]);
    finding.override = { severity: "Medium", reason: "Reachable only over the VPN." };
    expect(open(project, [finding])).toEqual([]);
  });

  it("name a screenshot the preview could not load", () => {
    const project = readyProject();
    const finding = readyFinding(project, {
      body: `## Description\n\n![Login](asset:${IMAGE})\n\n## Remediation\n\nFix it.`,
    });
    expect(open(project, [finding])).toEqual([]);
    const [check] = open(project, [finding], new Set([IMAGE]));
    expect(check?.label).toBe("A screenshot in F-001 could not be loaded");
    expect(check?.focus?.target).toEqual({ text: `asset:${IMAGE}` });
  });

  it("note findings not retested in a retest, without counting them as open", () => {
    const project = readyProject();
    const fixed = readyFinding(project, { status: "Fixed" });
    const skipped = readyFinding(project, { number: 2, status: "Not retested" });
    const all = reportChecks(project, [fixed, skipped], refsOf([fixed, skipped]));
    expect(all.filter((c) => !c.ok)).toEqual([]);
    expect(all.filter((c) => c.notice).map((c) => c.label)).toEqual(["F-002 was not retested"]);
  });
});
