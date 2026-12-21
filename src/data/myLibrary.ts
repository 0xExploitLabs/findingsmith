import { APP_NAME } from "../brand";
import { readCvss } from "../domain/cvss";
import { newId } from "../domain/factories";
import type { Finding } from "../domain/types";
import { headingLines } from "../markdown/sections";
import {
  LIBRARY_CATEGORIES,
  LIBRARY_KINDS,
  type LibraryCategory,
  type LibraryEntry,
  type LibraryKind,
  libraryBody,
} from "./libraryEntry";

/**
 * A library entry of your own, kept in this browser for every project. It has
 * the fields of a built-in entry, but its text is one Markdown document with
 * `##` sections, so a finding saved to the library keeps the sections it had.
 */
export interface CustomEntry {
  id: string;
  title: string;
  kind: LibraryKind;
  /** "" when the entry has none. */
  category: LibraryCategory | "";
  cwe: string;
  owasp: string;
  /** A CVSS vector or a bare score, as a finding holds it; "" when unscored. */
  vector: string;
  tags: string[];
  body: string;
  createdAt: string;
  updatedAt: string;
}

export function createCustomEntry(init: Partial<CustomEntry> = {}): CustomEntry {
  const now = new Date().toISOString();
  return {
    id: newId(),
    title: "",
    kind: "Web",
    category: "",
    cwe: "",
    owasp: "",
    vector: "",
    tags: [],
    body: "## Description\n\n\n\n## Impact\n\n\n\n## Remediation\n\n\n\n## References\n\n",
    ...init,
    createdAt: now,
    updatedAt: now,
  };
}

const text = (v: unknown): string => (typeof v === "string" ? v : "");

const isKind = (v: unknown): v is LibraryKind => LIBRARY_KINDS.some((k) => k === v);
const isCategory = (v: unknown): v is LibraryCategory => LIBRARY_CATEGORIES.some((c) => c === v);

/** Reads a stored or imported entry, or null when it is not one. */
export function normalizeCustomEntry(raw: unknown): CustomEntry | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r: Record<string, unknown> = { ...raw };
  const id = text(r.id);
  if (!id) return null;
  const now = new Date().toISOString();
  return {
    id,
    title: text(r.title),
    kind: isKind(r.kind) ? r.kind : "Web",
    category: isCategory(r.category) ? r.category : "",
    cwe: text(r.cwe),
    owasp: text(r.owasp),
    vector: text(r.vector),
    tags: Array.isArray(r.tags) ? r.tags.filter((t): t is string => typeof t === "string") : [],
    body: text(r.body),
    createdAt: text(r.createdAt) || now,
    updatedAt: text(r.updatedAt) || now,
  };
}

/** Why an entry cannot be saved yet, or null when it can. */
export function entryProblem(entry: CustomEntry): string | null {
  if (!entry.title.trim()) return "Give the entry a title.";
  if (entry.vector.trim() && !readCvss(entry.vector).ok) return "Fix the CVSS vector.";
  return null;
}

/** An editable copy of a built-in entry. */
export function copyBuiltIn(entry: LibraryEntry): CustomEntry {
  const {
    id: _id,
    description: _d,
    impact: _i,
    remediation: _r,
    references: _f,
    ...fields
  } = entry;
  return createCustomEntry({ ...fields, tags: [...entry.tags], body: libraryBody(entry) });
}

/** A copy of one of your own entries, under a new id. */
export function copyCustom(entry: CustomEntry): CustomEntry {
  const { id: _id, createdAt: _c, updatedAt: _u, ...fields } = entry;
  return createCustomEntry({ ...fields, title: `${entry.title} (copy)`.trim() });
}

/** Sections that hold what was found on one engagement, emptied when a finding is saved. */
const ENGAGEMENT_SECTIONS = [
  "steps to reproduce",
  "proof of concept",
  "retest results",
  // What "Proof of concept" was called in findings written before it.
  "request and response",
];

/** The images of a write-up: they belong to the project they were pasted into. */
const IMAGE = /!\[[^\]\n]*\]\(asset:[0-9a-f-]{36}[^)\n]*\)/g;

/**
 * The write-up of a finding as the library keeps it: the sections specific to
 * the engagement are left with their heading only, and images are dropped.
 */
export function libraryText(body: string): string {
  const lines = body.split("\n");
  const drop = new Set<number>();
  const heads = headingLines(body);
  heads.forEach((h, i) => {
    if (!ENGAGEMENT_SECTIONS.includes(h.title.toLowerCase())) return;
    const end = heads[i + 1]?.line ?? lines.length;
    for (let l = h.line + 1; l < end; l++) drop.add(l);
  });
  const kept = lines.flatMap((line, l) => {
    if (drop.has(l)) return [];
    // An emptied section keeps one blank line under its heading, as a blank finding has.
    if (drop.has(l + 1)) return [line, ""];
    return [line.replace(IMAGE, "").trimEnd()];
  });
  return `${kept
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()}\n`;
}

/**
 * A finding as a new library entry. Its assets, status, notes and images stay
 * with the project. The kind, category and tags are taken from the built-in
 * entry it most likely came from, when there is one.
 */
export function entryFromFinding(
  finding: Pick<Finding, "title" | "cvss" | "cwe" | "body">,
  origin?: LibraryEntry,
): CustomEntry {
  return createCustomEntry({
    title: finding.title.trim(),
    kind: origin?.kind ?? "Web",
    category: origin?.category ?? "",
    owasp: origin?.owasp ?? "",
    tags: origin ? [...origin.tags] : [],
    cwe: finding.cwe.trim(),
    vector: finding.cvss.trim(),
    body: libraryText(finding.body),
  });
}

/** The built-in entry a finding was most likely added from: by title, else by CWE. */
export function originOf(
  finding: Pick<Finding, "title" | "cwe">,
  library: LibraryEntry[],
): LibraryEntry | undefined {
  const title = finding.title.trim().toLowerCase();
  const cwe = finding.cwe.trim().toUpperCase();
  return (
    library.find((e) => e.title.toLowerCase() === title) ??
    (cwe ? library.find((e) => e.cwe === cwe) : undefined)
  );
}

const FORMAT = "findingsmith-library";
const FORMAT_VERSION = 1;

interface LibraryFile {
  format: typeof FORMAT;
  formatVersion: number;
  exportedAt: string;
  entries: CustomEntry[];
}

export function libraryFile(entries: CustomEntry[]): Blob {
  const file: LibraryFile = {
    format: FORMAT,
    formatVersion: FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    entries,
  };
  return new Blob([JSON.stringify(file, null, 2)], { type: "application/json" });
}

/** The entries of a library file. Throws with a message for the person importing it. */
export function readLibraryFile(source: string): CustomEntry[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(source);
  } catch {
    throw new Error("The file is not valid JSON.");
  }
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error(`This is not a ${APP_NAME} library file.`);
  }
  const file: Record<string, unknown> = { ...parsed };
  if (file.format !== FORMAT || !Array.isArray(file.entries)) {
    throw new Error(`This is not a ${APP_NAME} library file.`);
  }
  if (typeof file.formatVersion === "number" && file.formatVersion > FORMAT_VERSION) {
    throw new Error(`This file was made by a newer version of ${APP_NAME}.`);
  }
  return file.entries.map(normalizeCustomEntry).filter((e): e is CustomEntry => e !== null);
}

/**
 * What importing writes: entries that are new, and newer copies of ones
 * already here. Nothing is deleted, and a copy here edited since is kept.
 */
export function entriesToImport(
  existing: CustomEntry[],
  incoming: CustomEntry[],
): { write: CustomEntry[]; added: number; updated: number } {
  const here = new Map(existing.map((e) => [e.id, e]));
  const write = incoming.filter((e) => {
    const mine = here.get(e.id);
    return !mine || e.updatedAt > mine.updatedAt;
  });
  const added = write.filter((e) => !here.has(e.id)).length;
  return { write, added, updated: write.length - added };
}
