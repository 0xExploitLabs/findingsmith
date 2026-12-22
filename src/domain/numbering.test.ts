import { describe, expect, it } from "vitest";
import { createFinding } from "./factories";
import { findingRef, nextNumber, numberFindings, renumber } from "./numbering";
import type { Finding, Severity } from "./types";

function finding(title: string, severity: Severity, fields: Partial<Finding> = {}): Finding {
  return { ...createFinding("p"), title, manualSeverity: severity, ...fields };
}

const titles = (fs: Finding[]) => Object.fromEntries(fs.map((f) => [f.title, f.number]));

describe("a finding's ID", () => {
  it("is the prefix and the number padded to three digits", () => {
    expect(findingRef("F", 1)).toBe("F-001");
    expect(findingRef("WEB", 42)).toBe("WEB-042");
    expect(findingRef("F", 1234)).toBe("F-1234");
    expect(findingRef("", 3)).toBe("F-003");
  });
});

describe("a new finding's number", () => {
  it("is one more than the highest, leaving gaps where findings were deleted", () => {
    expect(nextNumber([])).toBe(1);
    expect(nextNumber([{ number: 1 }, { number: 3 }])).toBe(4);
  });

  it("is past every number the project has given, though the finding was deleted", () => {
    expect(nextNumber([{ number: 1 }, { number: 3 }], 5)).toBe(6);
    expect(nextNumber([{ number: 7 }], 5)).toBe(8);
    expect(nextNumber([], 2)).toBe(3);
  });
});

describe("numbering a project's findings", () => {
  it("follows the severity order they had, so the IDs printed before stay", () => {
    const fs = [
      finding("telnet", "Medium", { order: 0 }),
      finding("sqli", "Critical", { order: 1 }),
      finding("banner", "Info", { order: 2 }),
      finding("redirect", "Medium", { order: 3 }),
    ];
    expect(titles(numberFindings(fs))).toEqual({ sqli: 1, telnet: 2, redirect: 3, banner: 4 });
  });

  it("keeps the numbers already given and numbers the rest after the highest", () => {
    const kept = finding("kept", "Low", { number: 5 });
    const fs = [kept, finding("new high", "High"), finding("new low", "Low")];
    const numbered = numberFindings(fs);
    expect(titles(numbered)).toEqual({ kept: 5, "new high": 6, "new low": 7 });
    expect(numbered[0]).toBe(kept);
  });

  it("gives a repeated number to the first finding only", () => {
    const fs = [finding("a", "Low", { number: 2 }), finding("b", "High", { number: 2 })];
    expect(titles(numberFindings(fs))).toEqual({ a: 2, b: 3 });
  });

  it("returns the same list when every finding has a number", () => {
    const fs = [finding("a", "Low", { number: 1 })];
    expect(numberFindings(fs)).toBe(fs);
  });
});

describe("renumbering", () => {
  it("numbers 1 to n in severity order, closing the gaps", () => {
    const fs = [
      finding("low", "Low", { number: 1 }),
      finding("critical", "Critical", { number: 3 }),
      finding("medium", "Medium", { number: 9 }),
    ];
    expect(titles(renumber(fs))).toEqual({ critical: 1, medium: 2, low: 3 });
  });
});
