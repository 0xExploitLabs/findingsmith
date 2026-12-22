import { describe, expect, it } from "vitest";
import { findingGaps } from "../domain/completeness";
import { createFinding } from "../domain/factories";
import { headingLines, proseLines } from "./sections";
import { hasContent, htmlAsText } from "./text";

describe("HTML in a write-up", () => {
  it("prints a payload as it was written", () => {
    for (const payload of [
      "<img src=x onerror=alert(1)>",
      "<script>alert(1)</script>",
      "<svg/onload=alert(1)>",
      '<a href="javascript:alert(1)">x</a>',
      "<div onclick=alert(1)>",
    ]) {
      expect(htmlAsText(payload)).toBe(payload);
    }
  });

  it("leaves out comments and the tags that only lay text out", () => {
    expect(htmlAsText("<!-- a note --><b>bold</b> and<br/>a &lt;tag&gt;")).toBe(
      "bold and\na <tag>",
    );
    expect(hasContent("<!-- only a note -->")).toBe(false);
    expect(hasContent("<!-- a note --> text")).toBe(true);
  });
});

describe("a write-up made to be slow", () => {
  it.each([
    ["comments that never end", "<!--".repeat(60_000)],
    ["tags that never end", "<a ".repeat(60_000)],
    ["a heading with a gap in it", `## a${" ".repeat(100_000)}b`],
    ["a heading with many gaps", `## ${"a #".repeat(40_000)}b`],
    ["a fence that is none", `${"`".repeat(100_000)} \``],
    ["quotes in quotes", ">".repeat(40_000)],
    ["lists in lists", "- ".repeat(40_000)],
    ["a line of spaces", `- ${" ".repeat(100_000)}x`],
  ])("is read at once: %s", (_, body) => {
    const start = performance.now();
    findingGaps({ ...createFinding("p"), body });
    hasContent(body);
    headingLines(body);
    proseLines(body);
    htmlAsText(body);
    expect(performance.now() - start).toBeLessThan(4000);
  });
});
