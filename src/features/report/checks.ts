import { ASSET_REF } from "../../data/assets";
import { findingGaps, listInWords } from "../../domain/completeness";
import { rate } from "../../domain/severity";
import { isRetest } from "../../domain/status";
import type { Finding, Project } from "../../domain/types";
import { findSection, proseLines, splitSections } from "../../markdown/sections";
import { type FieldName, type FocusTarget, requestFocus } from "../../state/focus";
import { href } from "../../state/router";

export interface Check {
  /** Unique among the checks of a report. */
  id: string;
  /** Whether it holds. A notice holds: it is worth knowing, not something to fix. */
  ok: boolean;
  label: string;
  /** A line of the report the check is about, quoted under its label. */
  quote?: string;
  /** Said for the reader's information; never counted as something to review. */
  notice?: boolean;
  /** Where to fix it. */
  link?: string;
  /** What that place focuses when the check is followed: `doc` names the screen. */
  focus?: { doc: string; target: FocusTarget };
}

/** Asks the place a check links to to focus what fixes it; call as its link is followed. */
export function followCheck(check: Check): void {
  if (check.focus) requestFocus(check.focus.doc, check.focus.target);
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

/** Words a writer leaves to come back to. Capitals only, so "a todo list" is prose. */
const MARKER = /\b(?:TODO|TBD|XXX)\b/;
const LOOSE_MARKER = /\[placeholder\]|lorem ipsum/i;

/** A line still holding a marker, outside code, which quotes evidence as it is. */
interface Marked {
  marker: string;
  line: string;
  section: string;
}

function markedLines(markdown: string): Marked[] {
  const out: Marked[] = [];
  for (const { text, section } of proseLines(markdown)) {
    const prose = text.replace(/`[^`]*`/g, "");
    const found = MARKER.exec(prose) ?? LOOSE_MARKER.exec(prose);
    if (found) out.push({ marker: found[0], line: text.trim(), section });
  }
  return out;
}

const markersCache = new WeakMap<Finding, Marked[]>();
function markersOf(finding: Finding): Marked[] {
  let marked = markersCache.get(finding);
  if (!marked) {
    marked = markedLines(finding.body);
    markersCache.set(finding, marked);
  }
  return marked;
}

/**
 * The example value in the new project's template that no report should
 * print: the scope row's target. The template's other wording, such as its
 * methodology, is fit to keep.
 */
const EXAMPLE = /\bapp\.example\.com\b/;

const QUOTE_LENGTH = 90;
/** A line as a reader would quote it: a table row without its outer pipes, cut short. */
function quote(line: string): string {
  const text = line.replace(/^\|/, "").replace(/\|$/, "").trim();
  return text.length > QUOTE_LENGTH ? `${text.slice(0, QUOTE_LENGTH - 1).trimEnd()}…` : text;
}

/**
 * What a reader would miss in the report as it stands, and what is already in
 * place: the report's particulars and sections, each finding, leftover
 * markers and example text, and, once the preview has rendered, screenshots
 * that did not load. Open checks come first, then notices, then those passed.
 */
export function reportChecks(
  project: Project,
  findings: Finding[],
  refs: Map<string, string>,
  /** Images the last render could not load, by asset id; unknown before a render. */
  missingImages?: ReadonlySet<string>,
): Check[] {
  const list: Check[] = [];
  const details = href({ name: "project", projectId: project.id, view: "details" });
  const detailsDoc = `details:${project.id}`;
  const toDetails = (target: FocusTarget) => ({
    link: details,
    focus: { doc: detailsDoc, target },
  });
  const toFinding = (f: Finding, target: FocusTarget) => ({
    link: href({ name: "finding", projectId: project.id, findingId: f.id }),
    focus: { doc: f.id, target },
  });
  const nameOf = (f: Finding) => refs.get(f.id) || f.title || "A finding";

  // Each check reads as what is true: "Client is set" once passed, "Client is not set" while open.
  const field = (id: FieldName, name: string, value: string) => {
    const ok = !!value.trim();
    list.push({ id, ok, label: `${name} is ${ok ? "" : "not "}set`, ...toDetails({ field: id }) });
  };
  field("client", "Client", project.client);
  field("preparedBy", "Prepared by", project.preparedBy);
  field("reportDate", "Report date", project.reportDate);
  field("startDate", "Testing period", project.startDate);

  const sections = splitSections(project.body);
  const section = (id: string, name: string, pattern: RegExp, title: string) => {
    const found = findSection(sections, pattern);
    list.push({
      id,
      ok: !!found,
      label: `${name} is ${found ? "" : "not "}written`,
      ...toDetails(found || hasHeading(project.body, title) ? { section: title } : { start: true }),
    });
  };
  section("summary", "Executive summary", /summary|overview/i, "Executive summary");
  section("scope", "Scope", /scope/i, "Scope");

  // The template's example values, left in place.
  let examples = 0;
  for (const s of sections) {
    const example = s.markdown.split("\n").find((line) => EXAMPLE.test(line));
    if (!example) continue;
    examples++;
    list.push({
      id: `example-${s.title}`,
      ok: false,
      label: `${s.title || "The report text"} still holds example text`,
      quote: quote(example.trim()),
      ...toDetails({ text: example.trim() }),
    });
  }

  // What each finding lacks, one line each, linked to the first thing it lacks.
  let incomplete = 0;
  for (const f of findings) {
    const gaps = gapsOf(f);
    if (gaps.length === 0) continue;
    incomplete++;
    list.push({
      id: `gaps-${f.id}`,
      ok: false,
      label: `${nameOf(f)} needs ${listInWords(gaps)}`,
      ...toFinding(f, gapTarget(f, gaps[0] ?? "")),
    });
  }
  if (findings.length > 0 && incomplete === 0) {
    list.push({
      id: "findings",
      ok: true,
      label:
        findings.length === 1
          ? "The finding is complete"
          : `All ${findings.length} findings are complete`,
    });
  }

  // A severity changed from its CVSS rating is explained in the report.
  const overridden = findings.filter((f) => rate(f).source === "override");
  const unexplained = overridden.filter((f) => !f.override?.reason.trim());
  for (const f of unexplained) {
    list.push({
      id: `reason-${f.id}`,
      ok: false,
      label: `${nameOf(f)} needs a reason for its changed severity`,
      ...toFinding(f, { field: "override-reason" }),
    });
  }
  if (overridden.length > 0 && unexplained.length === 0) {
    list.push({ id: "reasons", ok: true, label: "Every changed severity has a reason" });
  }

  // Markers left in the text, each quoted where it is.
  let markers = 0;
  for (const m of markedLines(project.body)) {
    list.push({
      id: `marker-report-${markers++}`,
      ok: false,
      label: `“${m.marker}” left in ${m.section || "the report text"}`,
      quote: quote(m.line),
      ...toDetails({ text: m.line }),
    });
  }
  for (const f of findings) {
    markersOf(f).forEach((m, i) => {
      markers++;
      list.push({
        id: `marker-${f.id}-${i}`,
        ok: false,
        label: `“${m.marker}” left in ${nameOf(f)}`,
        quote: quote(m.line),
        ...toFinding(f, { text: m.line }),
      });
    });
  }
  if (markers === 0) list.push({ id: "markers", ok: true, label: "No TODO or placeholder left" });
  if (examples === 0) list.push({ id: "examples", ok: true, label: "No example text left" });

  // Screenshots the last render could not load.
  if (missingImages) {
    const docs: { name: string; body: string; at: (id: string) => Partial<Check> }[] = [
      { name: "the report text", body: project.body, at: (id) => toDetails({ text: id }) },
      ...findings.map((f) => ({
        name: nameOf(f),
        body: f.body,
        at: (id: string) => toFinding(f, { text: id }),
      })),
    ];
    let images = 0;
    let broken = 0;
    for (const doc of docs) {
      for (const [ref, id] of doc.body.matchAll(ASSET_REF)) {
        images++;
        if (!id || !missingImages.has(id)) continue;
        list.push({
          id: `image-${broken++}`,
          ok: false,
          label: `A screenshot in ${doc.name} could not be loaded`,
          ...doc.at(ref),
        });
      }
    }
    if (images > 0 && broken === 0) {
      list.push({ id: "images", ok: true, label: "Every screenshot loads" });
    }
  }

  // In a retest, what was not retested is said, not fixed.
  if (isRetest(findings)) {
    for (const f of findings.filter((f) => f.status === "Not retested")) {
      list.push({
        id: `retest-${f.id}`,
        ok: true,
        notice: true,
        label: `${nameOf(f)} was not retested`,
        ...toFinding(f, { field: "status" }),
      });
    }
  }

  const rank = (c: Check) => (!c.ok ? 0 : c.notice ? 1 : 2);
  return list.sort((a, b) => rank(a) - rank(b));
}

function hasHeading(markdown: string, title: string): boolean {
  return new RegExp(`^ {0,3}## +${title}\\s*$`, "im").test(markdown);
}

/** Where a finding's first missing piece is filled in. */
export function gapTarget(finding: Finding, need: string): FocusTarget {
  if (need === "a title") return { field: "title" };
  if (need === "affected assets") return { field: "assets" };
  if (need === "a CVSS score") return { field: "cvss" };
  if (need === "remediation" && hasHeading(finding.body, "Remediation")) {
    return { section: "Remediation" };
  }
  return { start: true };
}
