import { compareFindings } from "./severity";
import type { Finding } from "./types";

/**
 * A finding's ID as every screen and the report print it: the project's
 * prefix and the finding's number, padded to three digits. `F-001`.
 */
export function findingRef(prefix: string, number: number): string {
  return `${prefix.trim() || "F"}-${String(number).padStart(3, "0")}`;
}

/**
 * The number a new finding gets: one more than the highest in the project, or
 * than `last`, the highest it had before deletions. Gaps stay.
 */
export function nextNumber(findings: Pick<Finding, "number">[], last = 0): number {
  return findings.reduce((max, f) => Math.max(max, f.number), last) + 1;
}

/**
 * Gives a number to every finding of one project that lacks one, or shares
 * one with a finding before it. Those are numbered after the highest, most
 * severe first: a project saved before IDs were stable keeps the IDs it
 * printed, which followed the severity order. Findings that keep their
 * number are returned as they were.
 */
export function numberFindings(findings: Finding[]): Finding[] {
  const taken = new Set<number>();
  const missing = new Set<Finding>();
  for (const f of findings) {
    if (f.number > 0 && !taken.has(f.number)) taken.add(f.number);
    else missing.add(f);
  }
  if (missing.size === 0) return findings;
  let next = Math.max(0, ...taken);
  const given = new Map(
    [...missing].sort(compareFindings).map((f) => [f, { ...f, number: ++next }] as const),
  );
  return findings.map((f) => given.get(f) ?? f);
}

/**
 * Numbers the findings 1 to n in severity order, closing the gaps deletions
 * left. Findings whose number does not change are returned as they were.
 */
export function renumber(findings: Finding[]): Finding[] {
  const numbers = new Map([...findings].sort(compareFindings).map((f, i) => [f, i + 1] as const));
  return findings.map((f) => {
    const number = numbers.get(f) ?? f.number;
    return number === f.number ? f : { ...f, number };
  });
}
