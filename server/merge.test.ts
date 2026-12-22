import { describe, expect, it } from "vitest";
import { createFinding, createProject } from "../src/domain/factories";
import type { Finding } from "../src/domain/types";
import { withSection } from "../src/markdown/sections";
import { mergeBody, mergeFinding, mergeProject } from "./merge";

const doc = (...sections: [string, string][]) =>
  sections.map(([title, text]) => `## ${title}\n\n${text}\n`).join("\n");

const BASE = doc(["Description", ""], ["Impact", "Old impact."], ["Remediation", ""]);
const AGENT = doc(["Description", ""], ["Impact", "Old impact."], ["Remediation", "Agent's."]);

describe("a document changed on both sides", () => {
  it("is the side that changed, to the letter, when only one did", () => {
    const mine = BASE.replace("Old impact.", "Mine.  \n");
    expect(mergeBody(BASE, mine, BASE)).toBe(mine);
    expect(mergeBody(BASE, BASE, AGENT)).toBe(AGENT);
    expect(mergeBody(BASE, mine, mine)).toBe(mine);
  });

  it("has the text of both in different sections", () => {
    const mine = doc(["Description", "Mine."], ["Impact", "Old impact."], ["Remediation", ""]);
    const both = doc(
      ["Description", "Mine."],
      ["Impact", "Old impact."],
      ["Remediation", "Agent's."],
    );
    expect(mergeBody(BASE, mine, AGENT)).toBe(both);
    expect(mergeBody(BASE, AGENT, mine)).toBe(both);
  });

  it("has mine where both wrote, also when I emptied it", () => {
    const mine = doc(["Description", ""], ["Impact", "Mine."], ["Remediation", ""]);
    const theirs = doc(["Description", ""], ["Impact", "Agent's."], ["Remediation", ""]);
    expect(mergeBody(BASE, mine, theirs)).toBe(mine);
    const emptied = doc(["Description", ""], ["Impact", ""], ["Remediation", ""]);
    expect(mergeBody(BASE, emptied, theirs)).toBe(emptied);
  });

  it("leaves a heading close under the text above it, where I put it", () => {
    const mine = "Mine.\n## Description\nMine.\n## Impact\nOld impact.\n## Remediation";
    expect(mergeBody(BASE, mine, AGENT)).toBe(
      "Mine.\n## Description\nMine.\n## Impact\nOld impact.\n## Remediation\n\nAgent's.\n",
    );
  });

  it("takes a comment of mine for text, though it is not printed", () => {
    const base = "## Impact\n\n\n";
    const mine = "## Impact\n\n<!-- ask Dana -->\n";
    expect(mergeBody(base, mine, "## Impact\n\nAgent's.\n")).toBe(mine);
  });

  it("does not take a space or an untouched list marker for a change of mine", () => {
    const base = "## Impact\n\n\n\n## Steps\n\n1.\n";
    const theirs = "## Impact\n\nAgent's.\n\n## Steps\n\n1. Agent's.\n";
    expect(mergeBody(base, "## Impact\n\n \n\n## Steps\n\n1. \n", theirs)).toBe(theirs);
  });

  it("keeps text before the first heading, from either side", () => {
    const mine = `Mine first.\n\n${BASE}`;
    expect(mergeBody(BASE, mine, AGENT)).toBe(`Mine first.\n\n${AGENT}`);
    expect(mergeBody("", "Mine.", doc(["Impact", "Agent's."]))).toBe(
      "Mine.\n\n## Impact\n\nAgent's.\n",
    );
  });
});

describe("headings that I", () => {
  it("renamed keep their new name, and new text under the old one stays under it", () => {
    const mine = BASE.replace("## Impact", "## Business impact");
    expect(mergeBody(BASE, mine, AGENT)).toBe(AGENT.replace("## Impact", "## Business impact"));
    const theirs = BASE.replace("Old impact.", "Agent's impact.");
    const merged = mergeBody(BASE, mine, theirs);
    expect(merged).toContain("## Business impact\n\nOld impact.");
    expect(merged).toContain("## Impact\n\nAgent's impact.");
  });

  it("removed stay away, unless new text was written under them", () => {
    const mine = doc(["Description", "Mine."], ["Impact", "Old impact."]);
    expect(mergeBody(BASE, mine, BASE)).toBe(mine);
    expect(mergeBody(BASE, mine, AGENT)).toBe(`${mine}\n## Remediation\n\nAgent's.\n`);
    // And the other way round: my text under a heading that somebody else removed.
    expect(mergeBody(BASE, AGENT, mine)).toBe(`${mine}\n## Remediation\n\nAgent's.\n`);
  });

  it("moved stay where I put them", () => {
    const mine = doc(["Remediation", ""], ["Impact", "Old impact."], ["Description", "Mine."]);
    expect(mergeBody(BASE, mine, AGENT)).toBe(
      doc(["Remediation", "Agent's."], ["Impact", "Old impact."], ["Description", "Mine."]),
    );
    expect(mergeBody(BASE, AGENT, mine)).toBe(
      doc(["Remediation", "Agent's."], ["Impact", "Old impact."], ["Description", "Mine."]),
    );
  });

  it("added stand beside those an agent added, and one that both added is mine", () => {
    const mine = `${BASE}\n## Notes\n\nMine.\n`;
    const theirs = `${BASE}\n## Proof of concept\n\nAgent's.\n`;
    const merged = mergeBody(BASE, mine, theirs);
    expect(merged).toContain("## Notes\n\nMine.");
    expect(merged).toContain("## Proof of concept\n\nAgent's.");
    expect(mergeBody(BASE, mine, theirs.replace("Proof of concept", "notes"))).toBe(mine);
    // Mine is only a heading yet: there is nothing to win.
    const started = `${BASE}\n## Proof of concept\n`;
    expect(mergeBody(BASE, started, theirs)).toContain("## Proof of concept\n\nAgent's.");
  });

  it("repeated are told apart by what is under them", () => {
    const mine = BASE.replace("## Impact", "## Impact\n\nMine, a new one.\n\n## Impact");
    const theirs = BASE.replace("Old impact.", "Agent's impact.");
    const merged = mergeBody(BASE, mine, theirs);
    expect(merged.match(/## Impact/g)).toHaveLength(2);
    expect(merged).toContain("Mine, a new one.");
    expect(merged).toContain("Agent's impact.");
    expect(merged).not.toContain("Old impact.");
  });
});

describe("a code block that I am still typing", () => {
  const steps = "```http\nGET / HTTP/1.1\n```";
  const base = doc(["Description", ""], ["Impact", ""], ["Steps", steps], ["References", ""]);
  const open = base.replace("## Description\n", "## Description\n\n```\ncurl");
  const closed = base.replace("## Description\n", "## Description\n\n```\ncurl x\n```\n");

  it.each([
    ["Impact", base.replace("## Impact\n\n", "## Impact\n\nAgent's.")],
    ["References", base.replace("## References\n\n", "## References\n\nAgent's.")],
  ])("does not swallow what an agent wrote in %s meanwhile", (_, theirs) => {
    const stored = mergeBody(base, open, theirs);
    expect(stored).toContain("Agent's.");
    const after = mergeBody(open, closed, stored);
    expect(after).toContain("Agent's.");
    expect(after).toContain("curl x\n```");
    expect(after).toContain(steps);
    expect(after.match(/^## /gm)).toHaveLength(4);
  });

  it("nor when a later block says no language", () => {
    const base = doc(["Description", ""], ["Impact", ""], ["Steps", "```\nid\n```"], ["Last", ""]);
    const open = base.replace("## Description\n", "## Description\n\n```\ncurl");
    const merged = mergeBody(base, open, withSection(base, "Impact", "Agent's."));
    expect(merged).toContain("## Impact\n\nAgent's.");
    expect(merged.match(/^## /gm)).toHaveLength(4);
  });

  it("nor when it runs to the end of the document", () => {
    const base = doc(["Description", ""], ["Impact", ""]);
    const open = base.replace("## Description\n", "## Description\n\n```\ncurl");
    const theirs = base.replace("## Impact\n\n", "## Impact\n\nAgent's.");
    const stored = mergeBody(base, open, theirs);
    expect(mergeBody(open, `${open.replace("curl", "curl x\n```")}`, stored)).toBe(
      theirs.replace("## Description\n", "## Description\n\n```\ncurl x\n```"),
    );
  });
});

describe("the fields of a record", () => {
  const base: Finding = { ...createFinding("p"), title: "One", updatedAt: "2026-01-01" };
  const merge = (mine: Partial<Finding>, theirs: Partial<Finding>) =>
    mergeFinding(base, { ...base, ...mine }, { ...base, ...theirs });

  it("are each from the side that changed it, and mine where both did", () => {
    expect(
      merge(
        { title: "Mine", status: "Fixed", notes: "Private", updatedAt: "2026-01-02" },
        {
          title: "Agent's",
          cwe: "CWE-89",
          cve: "CVE-2021-44228",
          assets: ["a"],
          updatedAt: "2026-01-03",
        },
      ),
    ).toEqual({
      ...base,
      title: "Mine",
      status: "Fixed",
      notes: "Private",
      cwe: "CWE-89",
      cve: "CVE-2021-44228",
      assets: ["a"],
      updatedAt: "2026-01-03",
    });
    expect(merge({ assets: ["mine"] }, { assets: ["agent's"] }).assets).toEqual(["mine"]);
  });

  it("that rate it go together: an agent's vector does not overrule the severity I gave", () => {
    const cvss = "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H";
    const mine = merge({ manualSeverity: "Low" }, { cvss });
    expect(mine).toMatchObject({ manualSeverity: "Low", cvss: "" });
    expect(merge({ title: "Mine" }, { cvss })).toMatchObject({ title: "Mine", cvss });
  });

  it("that say which properties show are joined, one by one", () => {
    const { properties } = merge(
      { cve: "CVE-2021-44228", properties: ["cvss", "cve"] },
      { cwe: "CWE-89", properties: ["cvss", "cwe"] },
    );
    expect(properties).toEqual(["cvss", "cwe", "cve"]);
    expect(merge({ properties: [] }, { properties: ["cvss", "cwe"] }).properties).toEqual(["cwe"]);
  });

  it("of a project too, with its text by section", () => {
    const base = createProject("Acme");
    const merged = mergeProject(
      base,
      { ...base, client: "Mine", body: `${base.body}\n## Mine\n\nMine.\n` },
      {
        ...base,
        version: "2.0",
        body: base.body.replace("## Executive summary\n", "## Executive summary\n\nAgent's."),
      },
    );
    expect(merged).toMatchObject({ client: "Mine", version: "2.0" });
    expect(merged.body).toContain("## Mine\n\nMine.");
    expect(merged.body).toContain("Agent's.");
  });
});
