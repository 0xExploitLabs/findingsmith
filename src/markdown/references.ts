import type { Definition, Image, Link, Nodes } from "mdast";
import { toMarkdown } from "mdast-util-to-markdown";
import { parseMarkdown } from "./parse";

/** Whether a line may define a reference: `[1]: https://…`. Most documents have none. */
const MAY_DEFINE = /^[ >\t]*(?:(?:[-*+]|\d+[.)])[ \t]+)?\[[^\]\n]+\]:/m;

/**
 * A document with each reference written out where it is used: `[advisory][1]`
 * becomes `[advisory](https://…)`. The report prints a document in parts, and
 * a part does not know what another defines.
 */
export function withReferences(markdown: string): string {
  if (!MAY_DEFINE.test(markdown)) return markdown;
  const defined = new Map<string, Definition>();
  const edits: { from: number; to: number; text: string }[] = [];
  const tree = parseMarkdown(markdown);
  const walk = (node: Nodes, visit: (node: Nodes) => void) => {
    visit(node);
    if ("children" in node) for (const child of node.children) walk(child, visit);
  };
  walk(tree, (node) => {
    // The first of two definitions counts.
    if (node.type === "definition" && !defined.has(node.identifier)) {
      defined.set(node.identifier, node);
    }
  });
  // A bar would end the cell of a table it is in.
  const written = (node: Link | Image) =>
    toMarkdown({ ...node, url: node.url.replaceAll("|", "%7C") })
      .trimEnd()
      .replaceAll("|", "\\|");
  walk(tree, (node) => {
    if (node.type !== "linkReference" && node.type !== "imageReference") return;
    const { url, title } = defined.get(node.identifier) ?? {};
    const from = node.position?.start.offset;
    const to = node.position?.end.offset;
    if (url === undefined || from === undefined || to === undefined) return;
    if (node.type === "imageReference") {
      edits.push({ from, to, text: written({ type: "image", url, title, alt: node.alt }) });
      return;
    }
    // Its text stays as it is written, up to the bracket that ends it.
    const end = node.children.at(-1)?.position?.end.offset;
    // "[](url)" without its first bracket.
    const target = written({ type: "link", url, title, children: [] }).slice(1);
    if (end !== undefined) edits.push({ from: end, to, text: target });
  });
  let out = "";
  let at = 0;
  for (const { from, to, text } of edits.sort((a, b) => a.from - b.from)) {
    out += markdown.slice(at, from) + text;
    at = to;
  }
  return out + markdown.slice(at);
}
