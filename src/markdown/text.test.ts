import { toString as mdToString } from "mdast-util-to-string";
import { describe, expect, it } from "vitest";
import { findingGaps } from "../domain/completeness";
import { createFinding } from "../domain/factories";
import { parseMarkdown } from "./parse";
import { withReferences } from "./references";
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
      "<p id=x onclick=alert(1)>",
      '<p style="x">',
    ]) {
      expect(htmlAsText(payload)).toBe(payload);
    }
  });

  it("leaves out comments and the tags that only lay text out", () => {
    expect(htmlAsText("<!-- a note --><b>bold</b> and<br/>a &lt;tag&gt;")).toBe(
      "bold and\na <tag>",
    );
    expect(htmlAsText('<p align="center">Centred</p><details open>more</details>')).toBe(
      "Centredmore",
    );
    expect(hasContent("<!-- only a note -->")).toBe(false);
    expect(hasContent("<!-- a note --> text")).toBe(true);
  });
});

describe("a line that starts with many markers", () => {
  const codeIn = (markdown: string) => {
    const [node] = parseMarkdown(markdown).children;
    return node?.type === "code" ? node.value : undefined;
  };

  it("is whole in a code block, whatever it is made of", () => {
    for (const line of [
      `${">".repeat(60)} BOF 41414141`,
      `${"- ".repeat(55)}end`,
      `${">".repeat(60)}1234.5`,
      `${"1. ".repeat(60)}x`,
      `${"> * ".repeat(300)}x`,
    ]) {
      expect(codeIn(`\`\`\`\n${line}\n\`\`\``)).toBe(line);
      expect(codeIn(`    ${line}`)).toBe(line);
    }
  });

  it("keeps all its text outside of one, and a long rule stays a rule", () => {
    expect(mdToString(parseMarkdown(`${">".repeat(60)} text`))).toBe(`${">".repeat(10)} text`);
    expect(parseMarkdown("- ".repeat(80)).children[0]?.type).toBe("thematicBreak");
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
    ["a line that never defines anything", " ".repeat(100_000)],
    ["a line of spaces", `- ${" ".repeat(100_000)}x`],
  ])("is read at once: %s", (_, body) => {
    const start = performance.now();
    findingGaps({ ...createFinding("p"), body });
    hasContent(body);
    headingLines(body);
    proseLines(body);
    htmlAsText(body);
    withReferences(body);
    expect(performance.now() - start).toBeLessThan(4000);
  });
});
