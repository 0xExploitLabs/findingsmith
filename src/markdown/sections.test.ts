import { describe, expect, it } from "vitest";
import { headingLines, splitSections } from "./sections";

describe("splitSections", () => {
  it("splits at level-2 headings and keeps deeper headings inside", () => {
    const doc =
      "Intro text.\n\n## Description\n\nIt breaks.\n\n### Detail\n\nMore.\n\n## Remediation\n\n- Fix it\n";
    expect(splitSections(doc)).toEqual([
      { title: "", markdown: "Intro text." },
      { title: "Description", markdown: "It breaks.\n\n### Detail\n\nMore." },
      { title: "Remediation", markdown: "- Fix it" },
    ]);
  });
  it("ignores headings inside fenced code", () => {
    const doc = "## Steps\n\n```md\n## not a heading\n```\n";
    expect(splitSections(doc)).toHaveLength(1);
  });
  it("drops empty sections from the template", () => {
    expect(splitSections("## Description\n\n\n\n## Impact\n\nReal impact.\n")).toEqual([
      { title: "Impact", markdown: "Real impact." },
    ]);
  });
  it("uses the heading's text, not its markup", () => {
    expect(splitSections("## **Bold** `title`\n\nx")[0]?.title).toBe("Bold title");
  });
});

describe("empty template content", () => {
  it("a section holding only an empty list marker is empty", () => {
    expect(splitSections("## Steps to reproduce\n\n1. \n\n## Impact\n\nReal.\n")).toEqual([
      { title: "Impact", markdown: "Real." },
    ]);
  });
});

describe("headingLines", () => {
  it("lists every ## heading with its line, empty sections too", () => {
    const doc =
      "## Executive summary\n\n## Scope\n\nThe app.\n\n### Detail\n\n## **Bold** `title` ##\n";
    expect(headingLines(doc)).toEqual([
      { title: "Executive summary", line: 0 },
      { title: "Scope", line: 2 },
      { title: "Bold title", line: 8 },
    ]);
  });
  it("skips headings inside fenced code, until the fence closes", () => {
    const doc =
      "```md\n## not a heading\n```\n## Steps\n~~~~\n## nor this\n```\n## still code\n~~~~\n";
    expect(headingLines(doc)).toEqual([{ title: "Steps", line: 3 }]);
  });
  it("needs a space after the hashes and some text", () => {
    expect(headingLines("##Tight\n## \n# Title\n")).toEqual([]);
  });
});
