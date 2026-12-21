import { findSection, splitSections } from "../markdown/sections";
import { cvssOf } from "./severity";
import type { Finding } from "./types";

type Readable = Pick<
  Finding,
  "title" | "body" | "cvss" | "manualSeverity" | "properties" | "assets"
>;

/** One thing the report needs from a finding, and whether the finding has it. */
export interface FindingCheck {
  /** As a checklist names it: "Remediation". */
  label: string;
  /** As a sentence after "needs" says it: "remediation". */
  need: string;
  done: boolean;
}

/**
 * What the report needs from a finding, in the order the editor lists it:
 * title, write-up, remediation, affected assets, and a CVSS score while the
 * finding is scored with CVSS.
 */
export function findingChecks(finding: Readable): FindingCheck[] {
  const sections = splitSections(finding.body);
  const checks: FindingCheck[] = [
    { label: "Title", need: "a title", done: !!finding.title.trim() },
    { label: "Write-up", need: "a write-up", done: sections.length > 0 },
    {
      label: "Remediation",
      need: "remediation",
      // Asked for once there is a write-up to put it in.
      done: sections.length === 0 || !!findSection(sections, /remediat|recommend|fix|mitigat/i),
    },
    {
      label: "Affected assets",
      need: "affected assets",
      done: finding.assets.some((a) => a.trim()),
    },
  ];
  // A finding rated without CVSS, by removing the property, is not asked for a score.
  if (finding.properties.includes("cvss")) {
    checks.push({
      label: "CVSS score",
      need: "a CVSS score",
      done: !!cvssOf(finding) || finding.manualSeverity === "Info",
    });
  }
  return checks;
}

/**
 * What a finding still lacks before it reads as finished in the report, in
 * words that follow "needs": "a title", "remediation". Empty when complete.
 */
export function findingGaps(finding: Readable): string[] {
  return findingChecks(finding)
    .filter((c) => !c.done)
    .map((c) => c.need);
}

/** "a title, a write-up and a CVSS score". */
export function listInWords(items: string[]): string {
  if (items.length < 2) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}
