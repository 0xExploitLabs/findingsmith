import { describe, expect, it } from "vitest";
import { createFinding } from "./factories";
import { findingRef, nextNumber, numberFindings, renumber, settleNumbers } from "./numbering";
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

describe("storing findings beside others written meanwhile", () => {
  const settle = (saving: Finding[], others: Finding[], last = 0, stored = new Map()) =>
    titles(settleNumbers(saving, { others, stored, last }));

  it("leaves a number nobody else has", () => {
    const saving = [finding("new", "Low", { number: 2 })];
    expect(settle(saving, [finding("other", "Low", { number: 1 })])).toEqual({ new: 2 });
  });

  it("gives the next free number when another finding took it first", () => {
    const saving = [finding("new", "Low", { number: 2 }), finding("newer", "Low", { number: 3 })];
    const others = [finding("agent's", "Low", { number: 2 })];
    expect(settle(saving, others)).toEqual({ new: 4, newer: 3 });
    expect(settle(saving, others, 9)).toEqual({ new: 10, newer: 3 });
  });

  it("keeps the number it was given then, though the tab still sends the old one", () => {
    const saving = [finding("new", "Low", { number: 2 })];
    const others = [
      finding("agent's", "Low", { number: 2 }),
      finding("later", "Low", { number: 4 }),
    ];
    expect(settle(saving, others, 0, new Map([[saving[0]?.id, 3]]))).toEqual({ new: 3 });
  });
});
