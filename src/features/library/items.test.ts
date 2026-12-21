import { describe, expect, it } from "vitest";
import { LIBRARY } from "../../data/library";
import { createCustomEntry } from "../../data/myLibrary";
import {
  builtInItem,
  bySeverity,
  customItem,
  type Filters,
  filterItems,
  findingFrom,
  kindCounts,
} from "./items";

const mine = customItem(
  createCustomEntry({
    title: "Printer web console without a password",
    kind: "Network",
    category: "Infrastructure",
    vector: "CVSS:3.1/AV:A/AC:L/PR:N/UI:N/S:U/C:L/I:L/A:L",
    tags: ["printer"],
  }),
);
const items = [mine, ...LIBRARY.map(builtInItem)];
const all: Filters = { query: "", kind: "All", severity: "Any", category: "Any", source: "All" };

describe("library search and filters", () => {
  it("find Kerberoasting from the start of a word, best first", () => {
    const found = filterItems(items, { ...all, query: "kerb" });
    expect(found[0]?.title).toMatch(/Kerberoast/);
  });

  it("forgive a slip and match a CWE", () => {
    expect(filterItems(items, { ...all, query: "deserialisaton" })[0]?.cwe).toBe("CWE-502");
    expect(filterItems(items, { ...all, query: "cwe-89" })[0]?.id).toBe("sqli");
  });

  it("list one kind only, and combine with severity, category and source", () => {
    const ad = filterItems(items, { ...all, kind: "Active Directory" });
    expect(ad.length).toBeGreaterThan(5);
    expect(new Set(ad.map((i) => i.kind))).toEqual(new Set(["Active Directory"]));
    const critical = filterItems(items, { ...all, kind: "Web", severity: "Critical" });
    expect(critical.every((i) => i.kind === "Web" && i.score?.severity === "Critical")).toBe(true);
    expect(filterItems(items, { ...all, source: "Mine" })).toEqual([mine]);
    expect(filterItems(items, { ...all, source: "Built-in" })).not.toContain(mine);
    expect(filterItems(items, { ...all, category: "Infrastructure", source: "Mine" })).toEqual([
      mine,
    ]);
  });

  it("count each kind under the other filters", () => {
    const counts = kindCounts(items, { ...all, source: "Mine", kind: "Web" });
    expect(counts.get("All")).toBe(1);
    expect(counts.get("Network")).toBe(1);
    expect(counts.get("Web")).toBe(0);
  });
});

describe("adding entries", () => {
  it("orders the most severe first", () => {
    const picked = ["user-enum", "sqli", "idor"].map((id) => items.find((i) => i.id === id));
    const sorted = bySeverity(picked.filter((i) => i !== undefined));
    expect(sorted.map((i) => i.id)).toEqual(["sqli", "idor", "user-enum"]);
  });

  it("fills the finding's title, vector, CWE and write-up with the steps left empty", () => {
    const sqli = items.find((i) => i.id === "sqli");
    if (!sqli) throw new Error("no sqli entry");
    const finding = findingFrom(sqli);
    expect(finding).toMatchObject({ title: "SQL injection", cwe: "CWE-89" });
    expect(finding.properties).toEqual(["cvss", "cwe"]);
    expect(finding.body).toMatch(/## Steps to reproduce\n\n1\. \n\n## Remediation/);
  });
});
