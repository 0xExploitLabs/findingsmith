import { describe, expect, it } from "vitest";
import { findingChecks, findingGaps, listInWords } from "./completeness";
import { createFinding } from "./factories";

describe("what a finding still needs", () => {
  it("is everything for a blank finding, whose template is only headings", () => {
    expect(findingGaps(createFinding("p"))).toEqual([
      "a title",
      "a write-up",
      "remediation",
      "affected assets",
      "a CVSS score",
    ]);
  });

  it("asks for affected assets until one is written", () => {
    const finding = { ...createFinding("p"), assets: ["  "] };
    expect(findingGaps(finding)).toContain("affected assets");
    finding.assets = ["https://app.example.com/login"];
    expect(findingGaps(finding)).not.toContain("affected assets");
  });

  it("asks for remediation until its section is written", () => {
    const finding = {
      ...createFinding("p"),
      title: "Open redirect",
      cvss: "6.1",
      assets: ["https://app.example.com/login"],
      body: "## Description\n\nThe `next` parameter is not validated.\n\n## Remediation\n\n",
    };
    expect(findingGaps(finding)).toEqual(["remediation"]);
    finding.body += "Allow only relative paths.";
    expect(findingGaps(finding)).toEqual([]);
  });

  it("does not ask an informational finding for a score", () => {
    const finding = { ...createFinding("p"), manualSeverity: "Info" as const };
    expect(findingGaps(finding)).not.toContain("a CVSS score");
  });

  it("does not ask for a score once the CVSS property is removed", () => {
    const finding = { ...createFinding("p"), properties: [] };
    expect(findingGaps(finding)).not.toContain("a CVSS score");
  });

  it("lists every check in order, with the ones done ticked", () => {
    const finding = { ...createFinding("p"), title: "Open redirect", cvss: "6.1" };
    expect(findingChecks(finding).map((c) => [c.label, c.done])).toEqual([
      ["Title", true],
      ["Write-up", false],
      ["Remediation", false],
      ["Affected assets", false],
      ["CVSS score", true],
    ]);
    expect(findingChecks({ ...finding, properties: [] }).map((c) => c.label)).not.toContain(
      "CVSS score",
    );
  });

  it("joins the gaps the way a sentence would", () => {
    expect(listInWords(["a title"])).toBe("a title");
    expect(listInWords(["a title", "a write-up", "a CVSS score"])).toBe(
      "a title, a write-up and a CVSS score",
    );
  });
});
