import { findingGaps } from "../../domain/completeness";
import type { Finding, Project } from "../../domain/types";
import { findSection, splitSections } from "../../markdown/sections";
import { href } from "../../state/router";

export interface Check {
  ok: boolean;
  label: string;
  /** Where to fix it, for a check that has not passed. */
  link?: string;
}

/**
 * What a finding still needs, kept per finding: a finding is replaced, never
 * changed, when it is edited, so the answer holds until it is. Parsing every
 * write-up of a large report on each check would take most of a second.
 */
const gapsCache = new WeakMap<Finding, string[]>();
export function gapsOf(finding: Finding): string[] {
  let gaps = gapsCache.get(finding);
  if (!gaps) {
    gaps = findingGaps(finding);
    gapsCache.set(finding, gaps);
  }
  return gaps;
}

/** Whether `gapsOf` would answer at once, without parsing. */
export function hasGapsCached(finding: Finding): boolean {
  return gapsCache.has(finding);
}

/** What a reader would miss in the report as it stands, and what is already in place. */
export function reportChecks(
  project: Project,
  findings: Finding[],
  refs: Map<string, string>,
): Check[] {
  const list: Check[] = [];
  const details = href({ name: "project", projectId: project.id, view: "details" });
  list.push({ ok: !!project.preparedBy.trim(), label: "“Prepared by” is set" });
  list.push({
    ok: !!findSection(splitSections(project.body), /summary/i),
    label: "Executive summary is written",
    link: details,
  });
  for (const f of findings) {
    const gaps = gapsOf(f);
    if (gaps.length > 0) {
      list.push({
        ok: false,
        label: `${refs.get(f.id) ?? ""} needs ${gaps.join(", ")}`,
        link: href({ name: "finding", projectId: project.id, findingId: f.id }),
      });
    }
  }
  if (findings.length > 0 && list.every((c) => c.ok)) {
    list.push({
      ok: true,
      label:
        findings.length === 1
          ? "The finding is complete"
          : `All ${findings.length} findings are complete`,
    });
  }
  return list;
}
