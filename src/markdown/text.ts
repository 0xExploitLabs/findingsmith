/**
 * What lies outside each stretch from `open` to the next `close`. Searched for
 * rather than matched: a pattern would look for the end again from every start,
 * which takes minutes on a long text that has none.
 */
function outside(text: string, open: string, close: string): string[] {
  const parts: string[] = [];
  for (let from = 0; ; ) {
    const start = text.indexOf(open, from);
    const end = start < 0 ? -1 : text.indexOf(close, start + open.length);
    if (end < 0) return [...parts, text.slice(from)];
    parts.push(text.slice(from, start));
    from = end + close.length;
  }
}

/**
 * Tags that only lay text out: nothing is lost with them. One with any other
 * attribute than these, or with more than a plain word in one, is evidence.
 */
const LAYOUT = new RegExp(
  "^/?(?:b|i|u|s|p|em|strong|small|sub|sup|mark|kbd|code|pre|div|span|font|center|details|summary|ul|ol|li|table|thead|tbody|tr|td|th|h[1-6]|hr|wbr)" +
    "(?:\\s+(?:open|align|valign|class|id|width|height|colspan|rowspan|start|color|size)(?:=(?:\"[\\w #%-]*\"|'[\\w #%-]*'|[\\w#%-]+))?)*" +
    "\\s*/?$",
  "i",
);

/**
 * HTML in Markdown, as the text a report prints for it. A line break is one, a
 * tag that only lays text out is left out, and any other is printed as it was
 * written: in a pentest report it is most likely the payload.
 */
export function htmlAsText(html: string): string {
  const shown = outside(html, "<!--", "-->").join("");
  let out = "";
  let from = 0;
  for (;;) {
    const start = shown.indexOf("<", from);
    const end = start < 0 ? -1 : shown.indexOf(">", start);
    if (end < 0) break;
    const tag = shown.slice(start + 1, end).trim();
    out += shown.slice(from, start);
    if (/^br\s*\/?$/i.test(tag)) out += "\n";
    else if (!LAYOUT.test(tag)) out += shown.slice(start, end + 1);
    from = end + 1;
  }
  return (out + shown.slice(from))
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .trim();
}

/**
 * True when somebody has written something, if only a comment that is not
 * printed. A list marker with nothing after it, such as the "1. " a template
 * leaves, does not count.
 */
export function isWritten(markdown: string): boolean {
  return markdown
    .split("\n")
    .some((line) => line.trim() && !/^\s*([-*+]|\d+[.)])(\s+\[[ xX]\])?\s*$/.test(line));
}

/** True when Markdown has visible content once rendered. */
export const hasContent = (markdown: string): boolean =>
  outside(markdown, "<!--", "-->").some(isWritten);
