import { describe, expect, it } from "vitest";
import { parseVector } from "../domain/cvss";
import { LIBRARY } from "./library";
import { LIBRARY_CATEGORIES, LIBRARY_KINDS } from "./libraryEntry";

describe("finding library", () => {
  it("has unique ids", () => {
    expect(new Set(LIBRARY.map((e) => e.id)).size).toBe(LIBRARY.length);
  });
  it("has entries for every kind of test", () => {
    for (const kind of LIBRARY_KINDS) {
      expect(LIBRARY.filter((e) => e.kind === kind).length, kind).toBeGreaterThanOrEqual(5);
    }
  });
  it.each(LIBRARY.map((e) => [e.id, e] as const))("%s has a valid, canonical vector", (_, e) => {
    const parsed = parseVector(e.vector);
    expect(parsed.ok).toBe(true);
    expect(parsed.ok && parsed.vector).toBe(e.vector);
    expect(LIBRARY_KINDS).toContain(e.kind);
    expect(LIBRARY_CATEGORIES).toContain(e.category);
    expect(e.description.length).toBeGreaterThan(40);
    expect(e.remediation.length).toBeGreaterThan(20);
  });
  it.each(LIBRARY.map((e) => [e.id, e] as const))("%s links its own CWE", (_, e) => {
    const id = e.cwe.match(/^CWE-(\d+)$/)?.[1];
    expect(id).toBeDefined();
    expect(e.references).toContain(`https://cwe.mitre.org/data/definitions/${id}.html`);
  });
});
