/** Inline HTML in Markdown is shown as its text content, never as tags. */
export function htmlAsText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<[^>]+>/g, "")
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
  isWritten(markdown.replace(/<!--[\s\S]*?-->/g, ""));
