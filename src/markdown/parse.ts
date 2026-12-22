import type { Nodes, Root } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { gfm } from "micromark-extension-gfm";

/** What opens a quote or a list, up to the character that makes it one. */
const OPENS = "(?:>|[-*+](?=[ \\t])|\\d{1,9}[.)](?=[ \\t]))";
/** A line that opens more than 50 in one another, up to the one after those. A rule, "- - -", opens none. */
const TOO_DEEP = new RegExp(
  `^(?!([-*])(?:[ \\t]*\\1)+[ \\t]*$)(?:[ \\t]*${OPENS}){50}[ \\t]*${OPENS}`,
  "gm",
);

/** Characters that open something, and what stands in for each: code points no text ever has. */
const OPENERS = ">-*+.)";
const FIRST_STAND_IN = 0xfdd0;
const STAND_IN = /[\ufdd0-\ufdd5]/g;

function putBack(node: Nodes): void {
  if ("value" in node) {
    node.value = node.value.replace(
      STAND_IN,
      (c) => OPENERS[c.charCodeAt(0) - FIRST_STAND_IN] ?? c,
    );
  }
  if ("children" in node) for (const child of node.children) putBack(child);
}

/**
 * CommonMark plus GitHub-flavoured tables, task lists, strikethrough and
 * autolinks. A line opens 50 quotes and lists at most: thousands, which no
 * report has, would take minutes to read or more memory than there is. The
 * next one is hidden from the parser, which then reads the rest as text, and
 * put back in what it made of it. So no text changes, in code neither.
 */
export function parseMarkdown(markdown: string): Root {
  let isCut = false;
  const shallow = markdown.replace(TOO_DEEP, (line) => {
    isCut = true;
    const opener = OPENERS.indexOf(line.at(-1) ?? "");
    return line.slice(0, -1) + String.fromCharCode(FIRST_STAND_IN + opener);
  });
  const tree = fromMarkdown(shallow, {
    extensions: [gfm()],
    mdastExtensions: [gfmFromMarkdown()],
  });
  if (isCut) putBack(tree);
  return tree;
}
