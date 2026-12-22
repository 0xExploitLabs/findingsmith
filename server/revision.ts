import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import type { Finding } from "../src/domain/types";
import { type Part, splitParts } from "../src/markdown/sections";
import { textOf } from "./merge";

/**
 * Names a finding's contents as an agent sees them: it changes with anything
 * an agent can read and write, and not with the tester's private notes or the
 * finding's place in the sidebar.
 */
export function revisionOf(f: Finding): string {
  const seen = [
    f.number,
    f.title,
    f.status,
    f.cvss,
    f.manualSeverity,
    f.override && [f.override.severity, f.override.reason],
    f.cwe,
    f.cve,
    f.assets,
    f.properties,
    f.body,
  ];
  return createHash("sha256").update(JSON.stringify(seen)).digest("hex").slice(0, 12);
}

/**
 * What an agent can see that differs between two states of a finding, in the
 * words it knows: "title", or the heading of a section.
 */
export function changesBetween(before: Finding, after: Finding): string[] {
  const fields: Record<string, (keyof Finding)[]> = {
    ID: ["number"],
    title: ["title"],
    rating: ["cvss", "manualSeverity", "override"],
    status: ["status"],
    affected_assets: ["assets"],
    cwe: ["cwe"],
    cve: ["cve"],
  };
  const changed = Object.keys(fields).filter((name) =>
    fields[name]?.some((key) => !isDeepStrictEqual(before[key], after[key])),
  );
  const was = splitParts(before.body);
  const now = splitParts(after.body);
  const under = (parts: Part[], title: string) =>
    parts.filter((p) => p.title.toLowerCase() === title.toLowerCase()).map(textOf);
  const titles = new Map([...was, ...now].map((p) => [p.title.toLowerCase(), p.title]));
  for (const title of titles.values()) {
    if (isDeepStrictEqual(under(was, title), under(now, title))) continue;
    changed.push(title || "the text before the first heading");
  }
  return changed;
}
