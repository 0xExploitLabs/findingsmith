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

/** A line that opens or closes fenced code. One with backticks after its own is code within a line. */
function fenceOf(text: string): { marks: string; info: string } | undefined {
  const [start, marks] = /^ {0,3}(`{3,}|~{3,})/.exec(text) ?? [];
  if (!start || !marks) return undefined;
  const info = text.slice(start.length);
  if (info.includes("\r") || (marks.startsWith("`") && info.includes("`"))) return undefined;
  return { marks, info: info.trim() };
}

interface Fences {
  /** The lines where a code block starts. */
  starts: number[];
  /** The document ends in a code block. */
  open: boolean;
  /** The first line in a block that would start another: the block shows it, or was not closed before it. */
  inner: string | undefined;
}

/**
 * Calls `visit` with each line of a document that is not inside fenced code,
 * and its number from 0. The fences on the lines in `ignored` count as text.
 */
function eachProseLine(
  markdown: string,
  visit: (text: string, line: number) => void,
  ignored?: ReadonlySet<number>,
): Fences {
  const starts: number[] = [];
  let open: string | null = null;
  let inner: string | undefined;
  for (const [line, text] of markdown.split("\n").entries()) {
    const fence = ignored?.has(line) ? undefined : fenceOf(text);
    if (open === null) {
      if (fence) {
        open = fence.marks;
        starts.push(line);
      } else visit(text, line);
    } else if (fence?.marks.startsWith(open)) {
      if (fence.info) inner ??= text;
      else open = null;
    }
  }
  return { starts, open: open !== null, inner };
}

/** The first line of fenced code that would start a block of its own; undefined when there is none. */
export const fenceInCode = (markdown: string): string | undefined =>
  eachProseLine(markdown, () => {}).inner;

/** A heading's text without its markup. An underscore inside a word is none. */
export const headingText = (markup: string): string =>
  markup.replace(/[*`]+|(?<![\p{L}\p{N}])_+|_+(?![\p{L}\p{N}])/gu, "").trim();

/** `text` without the run of `char` it ends in. */
function withoutLast(text: string, char: string): string {
  let end = text.length;
  while (end > 0 && text[end - 1] === char) end--;
  return text.slice(0, end);
}

/** The text of a `##` heading line, without its markup; undefined for any other line. */
function headingTitle(text: string): string | undefined {
  const start = /^ {0,3}## +/.exec(text)?.[0];
  if (!start || text.includes("\r")) return undefined;
  const written = withoutLast(text.slice(start.length), " ");
  // Closing hashes are none of it, where a space sets them off.
  const before = withoutLast(written, "#");
  const title = before.endsWith(" ") ? withoutLast(before, " ") : written;
  return headingText(title) || undefined;
}

function scanHeadings(markdown: string, ignored?: ReadonlySet<number>) {
  const headings: HeadingLine[] = [];
  const fences = eachProseLine(
    markdown,
    (text, line) => {
      const title = headingTitle(text);
      if (title) headings.push({ title, line });
    },
    ignored,
  );
  return { headings, ...fences };
}

/**
 * Every `##` heading of a document and the line it is on, empty sections
 * included: the document's outline as it is being written. A line scan, not a
 * parse, since it runs as the text is typed; fenced code is skipped.
 */
export function headingLines(markdown: string): HeadingLine[] {
  return scanHeadings(markdown).headings;
}

/** How many open blocks are looked for. A tester types one at a time, and each costs a scan for every block. */
const GUESSES = 5;

/**
 * The same for whoever writes into a document that is being typed: a code
 * block that is not closed yet does not swallow the headings under it. Its
 * fence pairs with the next block's, so which one is open is not to be seen
 * from the fences: it is the one that hides the most headings, or else the last.
 *
 * Where every block does end, one that holds another fence may as well be whole
 * and show it. It is, unless it hides headings that the document has nowhere else.
 */
function headingLinesWhileTyped(markdown: string): HeadingLine[] {
  const ignored = new Set<number>();
  let { headings, starts, open, inner } = scanHeadings(markdown);
  for (let guess = 0; guess < GUESSES && (open || inner !== undefined); guess++) {
    const without = starts.map((line) => ({
      line,
      ...scanHeadings(markdown, new Set([...ignored, line])),
    }));
    const next = without.reduce((a, b) => (b.headings.length >= a.headings.length ? b : a));
    if (!open && !findsOnlyNew(headings, next.headings)) break;
    ignored.add(next.line);
    ({ headings, starts, open, inner } = next);
  }
  return headings;
}

/** Whether a guess finds headings that were hidden, and none that is there already. */
function findsOnlyNew(seen: HeadingLine[], found: HeadingLine[]): boolean {
  const lines = new Set(seen.map((h) => h.line));
  const titles = new Set(seen.map((h) => h.title.toLowerCase()));
  const hidden = found.filter((h) => !lines.has(h.line));
  return hidden.length > 0 && hidden.every((h) => !titles.has(h.title.toLowerCase()));
}

/** A `##` heading of a document with the lines under it, or what comes before the first heading. */
export interface Part {
  /** The heading's text, without its markup; "" before the first. */
  title: string;
  /** The heading's own line; null before the first. */
  head: string | null;
  lines: string[];
  /** It was the end of its document: nothing has set it off from what may come after it now. */
  isEnd: boolean;
}

/** A document in parts that `joinParts` puts together again, to the letter. */
export function splitParts(markdown: string): Part[] {
  const lines = markdown.split("\n");
  const heads = headingLinesWhileTyped(markdown);
  return [
    { title: "", head: null, lines: lines.slice(0, heads[0]?.line), isEnd: heads.length === 0 },
    ...heads.map(({ title, line }, i) => ({
      title,
      head: lines[line] ?? "",
      lines: lines.slice(line + 1, heads[i + 1]?.line),
      isEnd: i === heads.length - 1,
    })),
  ];
}

export function joinParts(parts: Part[]): string {
  return parts
    .flatMap(({ head, lines, isEnd }, i) => {
      const all = head === null ? lines : [head, ...lines];
      const runsOn = isEnd && i < parts.length - 1 && !!all.at(-1)?.trim();
      return runsOn ? [...all, ""] : all;
    })
    .join("\n");
}

/**
 * Where the text under the `##` heading `title` starts and ends, without the
 * blank lines around it. Null when there is no such heading, or nothing under it.
 */
export function sectionSpan(markdown: string, title: string): { from: number; to: number } | null {
  const heads = headingLinesWhileTyped(markdown);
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
  const heads = headingLinesWhileTyped(markdown);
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
