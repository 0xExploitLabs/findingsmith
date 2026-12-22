import type { Root } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { gfm } from "micromark-extension-gfm";

/** A line that opens more than 50 quotes and lists in one another, and whatever else it opens. */
const TOO_DEEP = /^((?:[ \t]*(?:>|[-*+](?=[ \t])|\d{1,9}[.)](?=[ \t]))){50})([ \t>*+\-\d.)]+)/gm;

/**
 * CommonMark plus GitHub-flavoured tables, task lists, strikethrough and
 * autolinks. Quotes and lists go 50 deep: thousands of them, which no report
 * has, would take minutes to read or more memory than there is. What is deeper
 * counts as spaces, so that every position in the document stays the same.
 */
export function parseMarkdown(markdown: string): Root {
  const shallow = markdown.replace(
    TOO_DEEP,
    (_, kept: string, deeper: string) => kept + " ".repeat(deeper.length),
  );
  return fromMarkdown(shallow, { extensions: [gfm()], mdastExtensions: [gfmFromMarkdown()] });
}
