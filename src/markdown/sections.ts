import type { Heading } from "mdast";
import { toString as mdToString } from "mdast-util-to-string";
import { parseMarkdown } from "./parse";
import { hasContent } from "./text";

export interface Section {
  /** The `##` heading text, or "" for content before the first heading. */
  title: string;
  /** The section's Markdown, without its heading. */
  markdown: string;
}

/**
 * Splits a document at its level-2 headings. Headings inside code blocks are
 * ignored because the split follows the parsed tree, not the raw text. Empty
 * sections (a heading with nothing under it yet) are dropped.
 */
export function splitSections(markdown: string): Section[] {
  const tree = parseMarkdown(markdown);
  const heads = tree.children.filter((n): n is Heading => n.type === "heading" && n.depth === 2);
  const sections: Section[] = [];
  const intro = markdown.slice(0, heads[0]?.position?.start.offset ?? markdown.length);
  if (hasContent(intro)) sections.push({ title: "", markdown: intro.trim() });
  heads.forEach((h, i) => {
    const start = h.position?.end.offset ?? 0;
    const end = heads[i + 1]?.position?.start.offset ?? markdown.length;
    const body = markdown.slice(start, end).trim();
    if (hasContent(body)) sections.push({ title: mdToString(h).trim(), markdown: body });
  });
  return sections;
}

/** The section whose title matches, for checks such as "has a remediation". */
export function findSection(sections: Section[], pattern: RegExp): Section | undefined {
  return sections.find((s) => pattern.test(s.title));
}

export interface HeadingLine {
  /** The heading's text, without its markup. */
  title: string;
  /** Its line in the document, from 0. */
  line: number;
}

/** Calls `visit` with each line of a document that is not inside fenced code, and its number from 0. */
function eachProseLine(markdown: string, visit: (text: string, line: number) => void): void {
  let fence: string | null = null;
  markdown.split("\n").forEach((text, line) => {
    const open = /^ {0,3}(`{3,}|~{3,})/.exec(text);
    if (open?.[1]) {
      if (!fence) fence = open[1];
      else if (open[1][0] === fence[0] && open[1].length >= fence.length) fence = null;
      return;
    }
    if (!fence) visit(text, line);
  });
}

/** The text of a `##` heading line, without its markup; undefined for any other line. */
function headingTitle(text: string): string | undefined {
  const heading = /^ {0,3}## +(.*?)(?: +#+)? *$/.exec(text);
  return heading?.[1]?.replace(/[*_`]+/g, "").trim() || undefined;
}

/**
 * Every `##` heading of a document and the line it is on, empty sections
 * included: the document's outline as it is being written. A line scan, not a
 * parse, since it runs as the text is typed; fenced code is skipped.
 */
export function headingLines(markdown: string): HeadingLine[] {
  const out: HeadingLine[] = [];
  eachProseLine(markdown, (text, line) => {
    const title = headingTitle(text);
    if (title) out.push({ title, line });
  });
  return out;
}

/**
 * Where the text under the `##` heading `title` starts and ends, without the
 * blank lines around it. Null when there is no such heading, or nothing under it.
 */
export function sectionSpan(markdown: string, title: string): { from: number; to: number } | null {
  const heads = headingLines(markdown);
  const at = heads.findIndex((h) => h.title.toLowerCase() === title.toLowerCase());
  const head = heads[at];
  if (!head) return null;
  const lines = markdown.split("\n");
  const offsetOf = (line: number) =>
    lines.slice(0, line).reduce((sum, text) => sum + text.length + 1, 0);
  const start = offsetOf(head.line + 1);
  const under = markdown.slice(start, offsetOf(heads[at + 1]?.line ?? lines.length));
  if (!under.trim()) return null;
  const from = start + under.length - under.trimStart().length;
  return { from, to: from + under.trim().length };
}

/**
 * The document with `text` as the section under the `##` heading `title`: in
 * place of what the section held, or in a new section at the end.
 */
export function withSection(markdown: string, title: string, text: string): string {
  const heads = headingLines(markdown);
  const at = heads.findIndex((h) => h.title.toLowerCase() === title.toLowerCase());
  const head = heads[at];
  if (!head) {
    const before = markdown.trimEnd();
    return `${before ? `${before}\n\n` : ""}## ${title}\n\n${text.trim()}\n`;
  }
  const lines = markdown.split("\n");
  const rest = lines.slice(heads[at + 1]?.line ?? lines.length);
  return [...lines.slice(0, head.line + 1), "", text.trim(), "", ...rest].join("\n");
}

/**
 * Every line of a document outside fenced code, with the title of the `##`
 * section it is in ("" before the first heading). Headings are left out.
 */
export function proseLines(markdown: string): { text: string; section: string }[] {
  const out: { text: string; section: string }[] = [];
  let section = "";
  eachProseLine(markdown, (text) => {
    const title = headingTitle(text);
    if (title) section = title;
    else out.push({ text, section });
  });
  return out;
}
