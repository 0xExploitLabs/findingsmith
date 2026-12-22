import {
  LIBRARY_KINDS,
  type LibraryCategory,
  type LibraryEntry,
  type LibraryKind,
  libraryBody,
} from "../../data/libraryEntry";
import type { CustomEntry } from "../../data/myLibrary";
import { type CvssScore, readCvss } from "../../domain/cvss";
import type { Finding, Severity } from "../../domain/types";
import { fuzzyFilter } from "../workspace/fuzzy";

/** A built-in or a custom entry, as the library screen lists it. */
export type LibraryItem = {
  id: string;
  title: string;
  kind: LibraryKind;
  category: LibraryCategory | "";
  cwe: string;
  owasp: string;
  vector: string;
  tags: string[];
  /** The write-up a finding added from it starts with. */
  body: string;
  score: CvssScore | null;
} & ({ source: "builtin"; entry: LibraryEntry } | { source: "mine"; entry: CustomEntry });

const scoreOf = (vector: string): CvssScore | null => {
  if (!vector.trim()) return null;
  const read = readCvss(vector);
  return read.ok ? read.cvss : null;
};

export function builtInItem(entry: LibraryEntry): Extract<LibraryItem, { source: "builtin" }> {
  return {
    ...entry,
    body: libraryBody(entry),
    score: scoreOf(entry.vector),
    source: "builtin",
    entry,
  };
}

export function customItem(entry: CustomEntry): LibraryItem {
  return { ...entry, score: scoreOf(entry.vector), source: "mine", entry };
}

export const SOURCES = ["All", "Built-in", "Mine"] as const;
export type Source = (typeof SOURCES)[number];

export interface Filters {
  query: string;
  kind: LibraryKind | "All";
  severity: Severity | "Any";
  category: LibraryCategory | "Any";
  source: Source;
}

export const NO_FILTERS: Omit<Filters, "query" | "kind"> = {
  severity: "Any",
  category: "Any",
  source: "All",
};

/** Whether a severity, category or source filter is set. The kind is a tab, not a filter. */
export function hasFilters(f: Filters): boolean {
  return (
    f.severity !== NO_FILTERS.severity ||
    f.category !== NO_FILTERS.category ||
    f.source !== NO_FILTERS.source
  );
}

function passes(item: LibraryItem, f: Omit<Filters, "query">): boolean {
  return (
    (f.kind === "All" || item.kind === f.kind) &&
    (f.severity === "Any" || item.score?.severity === f.severity) &&
    (f.category === "Any" || item.category === f.category) &&
    (f.source === "All" || (f.source === "Mine") === (item.source === "mine"))
  );
}

/** What search matches: the title first, so a match there ranks highest. */
const searchText = (item: LibraryItem) =>
  [item.title, item.tags.join(" "), item.cwe, item.category, item.kind].join(" ");

/** The items the filters let through, best match first when there is a query. */
export function filterItems(items: LibraryItem[], f: Filters): LibraryItem[] {
  return fuzzyFilter(
    items.filter((item) => passes(item, f)),
    f.query,
    searchText,
  );
}

/** How many items each kind tab would show with the other filters and the query as they are. */
export function kindCounts(items: LibraryItem[], f: Filters): Map<LibraryKind | "All", number> {
  const shown = filterItems(items, { ...f, kind: "All" });
  return new Map<LibraryKind | "All", number>([
    ["All", shown.length],
    ...LIBRARY_KINDS.map((kind) => [kind, shown.filter((i) => i.kind === kind).length] as const),
  ]);
}

/** Where an entry sits: its kind, then its category unless that only repeats the kind. */
export function placeOf(item: Pick<LibraryItem, "kind" | "category">): string[] {
  return item.category && item.category !== item.kind ? [item.kind, item.category] : [item.kind];
}

/** Most severe first, unscored last; equal scores keep their order. */
export function bySeverity<T extends LibraryItem>(items: T[]): T[] {
  return [...items].sort((a, b) => (b.score?.score ?? -1) - (a.score?.score ?? -1));
}

/** What a finding added from an entry starts with. Later edits to the entry never reach it. */
export function findingFrom(item: LibraryItem): Partial<Finding> {
  return {
    title: item.title,
    cvss: item.vector,
    cwe: item.cwe,
    properties: item.cwe ? ["cvss", "cwe"] : ["cvss"],
    body: item.body,
  };
}
