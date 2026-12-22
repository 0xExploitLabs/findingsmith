import { describe, expect, it } from "vitest";
import { headingLines, sectionSpan, splitSections, withSection } from "./sections";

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
  it("does not take code within a line for a fence", () => {
    expect(headingLines("```id```\n\n## Impact\n").map((h) => h.title)).toEqual(["Impact"]);
  });
  it("keeps the underscores inside a word, as the report does", () => {
    const doc = "## user_id leak\n\nx\n\n## _Very_ __bad__\n\nx\n";
    expect(headingLines(doc).map((h) => h.title)).toEqual(["user_id leak", "Very bad"]);
    expect(splitSections(doc).map((s) => s.title)).toEqual(["user_id leak", "Very bad"]);
  });
  it("needs a space after the hashes and some text", () => {
    expect(headingLines("##Tight\n## \n# Title\n")).toEqual([]);
  });
});

describe("where a section's text is", () => {
  const doc =
    "Intro\n\n## Description\n\n\n\n## Impact\n\n  Old.\n\n### Detail\n\nOlder.\n\n## Last\nx";
  const textOf = (title: string) => {
    const span = sectionSpan(doc, title);
    return span && doc.slice(span.from, span.to);
  };

  it("is all that is under its heading, without the blank lines around it", () => {
    expect(textOf("impact")).toBe("Old.\n\n### Detail\n\nOlder.");
    expect(textOf("Last")).toBe("x");
  });

  it("is nowhere when there is none", () => {
    expect(textOf("Description")).toBeNull();
    expect(textOf("Missing")).toBeNull();
    expect(sectionSpan("## End", "End")).toBeNull();
  });
});

describe("writing one section while a code block is being typed", () => {
  const steps = "## Steps\n\n```http\nGET /\n```\n";
  const plain = "## Steps\n\n```\nid\n```\n";
  const typing = "## Description\n\n```\ncurl\n\n## Impact\n\n\n\n";

  it.each([
    ["a later block has a language", typing + steps],
    ["a later block has none", typing + plain],
    ["a block before it has a comment", `## First\n\n\`\`\`\n## run\n\`\`\`\n\n${typing}${steps}`],
  ])("finds it where %s", (_, doc) => {
    expect(withSection(doc, "Impact", "Bad.")).toBe(
      doc.replace("## Impact\n\n\n\n", "## Impact\n\nBad.\n\n"),
    );
  });

  it("leaves a closed block alone that a later open one follows", () => {
    const doc = "## Description\n\n```\n## run\nid\n```\n\n## Impact\n\n\n\n## Steps\n\n```\ncurl";
    expect(withSection(doc, "Impact", "Bad.")).toBe(
      doc.replace("## Impact\n\n\n\n", "## Impact\n\nBad.\n\n"),
    );
  });
});

describe("a closed code block that shows a heading and another fence", () => {
  const shown = "```markdown\n## Impact\n```json\n{}\n```\n\nAfter it.";

  it("keeps them: the section with that heading is the one outside of it", () => {
    const doc = `## Description\n\n${shown}\n\n## Impact\n\n\n\n## Steps\n\n\`\`\`\nid\n\`\`\`\n`;
    const written = withSection(doc, "Impact", "Bad.");
    expect(written).toBe(doc.replace("## Impact\n\n\n\n", "## Impact\n\nBad.\n\n"));
    expect(splitSections(written).map((s) => [s.title, s.markdown])).toEqual([
      ["Description", shown],
      ["Impact", "Bad."],
      ["Steps", "```\nid\n```"],
    ]);
  });
});

describe("a code block with thousands of fences in it", () => {
  const fences = Array.from({ length: 4000 }, (_, i) => `\`\`\`x${i}`).join("\n");

  it.each([
    ["closed", `${fences}\n\`\`\``],
    ["left open", fences],
  ])("is read at once when it is %s", (_, block) => {
    const start = performance.now();
    withSection(`## Description\n\n${block}\n\n## Impact\n\n## Steps\n`, "Impact", "Bad.");
    expect(performance.now() - start).toBeLessThan(1000);
  });
});

describe("writing one section", () => {
  const doc =
    "## Description\n\n\n\n## Impact\n\nOld.\n\n### Detail\n\nOlder.\n\n## References\n\n";

  it("replaces what is under its heading, and nothing else", () => {
    expect(withSection(doc, "impact", "New.\n")).toBe(
      "## Description\n\n\n\n## Impact\n\nNew.\n\n## References\n\n",
    );
  });

  it("fills an empty one, and the last one", () => {
    const filled = withSection(withSection(doc, "Description", "It breaks."), "References", "- a");
    expect(splitSections(filled).map((s) => [s.title, s.markdown])).toEqual([
      ["Description", "It breaks."],
      ["Impact", "Old.\n\n### Detail\n\nOlder."],
      ["References", "- a"],
    ]);
  });

  it("adds a section the document lacks at its end", () => {
    expect(withSection("## Impact\n\nOld.\n", "Proof of concept", "It works.")).toBe(
      "## Impact\n\nOld.\n\n## Proof of concept\n\nIt works.\n",
    );
    expect(withSection("", "Scope", "All of it.")).toBe("## Scope\n\nAll of it.\n");
  });

  it("does not take a heading inside code for the section", () => {
    const code = "## Steps\n\n```\n## Impact\n```\n";
    expect(splitSections(withSection(code, "Impact", "Real.")).map((s) => s.title)).toEqual([
      "Steps",
      "Impact",
    ]);
  });
});
