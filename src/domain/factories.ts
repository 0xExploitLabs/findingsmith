import { type LegacyLocation, legacyAssets } from "./legacy";
import {
  APPROACHES,
  type Finding,
  PROPERTIES,
  type Project,
  type PropertyKey,
  type VersionEntry,
} from "./types";

/** The properties a new finding starts with. CWE and CVE come from the picker or the library. */
const STARTING_PROPERTIES: PropertyKey[] = ["cvss"];

/** Whether a finding has a value for a property. */
function hasProperty(finding: Pick<Finding, PropertyKey>, key: PropertyKey): boolean {
  return !!finding[key].trim();
}

export function newId(): string {
  return crypto.randomUUID();
}

export function today(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * The starting document for a project: the sections every report needs. The
 * summary is left empty, with a prompt in the editor, so that the report never
 * prints a placeholder as if it had been written.
 */
const PROJECT_TEMPLATE = `## Executive summary



## Scope

| Target | Notes |
| --- | --- |
| https://app.example.com | Production web application |

Out of scope: third-party services.

## Methodology

Testing followed the OWASP Web Security Testing Guide, using manual techniques supported by automated tools.
`;

/** The starting document for a blank finding, in the order most published reports share. */
const FINDING_TEMPLATE = `## Description



## Impact



## Steps to reproduce

1.

## Remediation



## References

`;

/**
 * Sections a report may add, with the standard wording they start from
 * instead of an empty heading. The tester edits it to fit.
 */
export const STANDARD_SECTIONS: Record<string, string> = {
  "Confidentiality statement":
    "This document is the property of the client named on its cover and of the authors. It contains information about security weaknesses and must be shared only with those who need it to act on the findings.",
  Disclaimer:
    "A penetration test is a snapshot in time. The findings reflect what could be assessed within the agreed scope and time, and do not guarantee that no other weaknesses exist.",
};

export function createProject(name: string): Project {
  const now = new Date().toISOString();
  return {
    id: newId(),
    name,
    client: "",
    preparedBy: "",
    assessors: "",
    startDate: "",
    endDate: "",
    reportDate: today(),
    classification: "Confidential",
    version: "1.0",
    history: [],
    approach: "",
    reviewedBy: "",
    idPrefix: "F",
    lastNumber: 0,
    accent: "#036877",
    logoAssetId: null,
    body: PROJECT_TEMPLATE,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * A blank finding. `number` is its ID, which the caller picks so it is unique
 * in the project (see `nextNumber`); 0 leaves it to `numberFindings`.
 */
export function createFinding(
  projectId: string,
  { order = 0, number = 0 }: { order?: number; number?: number } = {},
): Finding {
  const now = new Date().toISOString();
  return {
    id: newId(),
    projectId,
    number,
    order,
    title: "",
    status: "Open",
    cvss: "",
    manualSeverity: "Medium",
    override: null,
    cwe: "",
    cve: "",
    assets: [],
    properties: [...STARTING_PROPERTIES],
    body: FINDING_TEMPLATE,
    notes: "",
    createdAt: now,
    updatedAt: now,
  };
}

/** A stored finding number, or 0 when it is not one. */
function positiveInteger(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : 0;
}

/** Fills in any field a stored or imported record lacks with its default. */
export function normalizeProject(raw: Partial<Project> & { id: string; name: string }): Project {
  const project = { ...createProject(raw.name), ...raw };
  return {
    ...project,
    version: typeof project.version === "string" ? project.version : "1.0",
    history: Array.isArray(project.history) ? project.history.map(versionEntry) : [],
    approach: APPROACHES.includes(project.approach as never) ? project.approach : "",
    reviewedBy: typeof project.reviewedBy === "string" ? project.reviewedBy : "",
    lastNumber: positiveInteger(project.lastNumber),
  };
}

function versionEntry(raw: Partial<VersionEntry>): VersionEntry {
  const text = (v: unknown) => (typeof v === "string" ? v : "");
  return {
    version: text(raw?.version),
    date: text(raw?.date),
    author: text(raw?.author),
    description: text(raw?.description),
  };
}

/** A finding as storage or a project file holds it, from any version. */
export type StoredFinding = Omit<Partial<Finding>, "properties"> &
  LegacyLocation & { id: string; projectId: string; properties?: unknown[] };

/** Affected assets as they are read: without spaces around them, empty lines and repeats. */
const cleanAssets = (assets: string[]): string[] => [
  ...new Set(assets.map((a) => a.trim()).filter(Boolean)),
];

/**
 * A finding that was read while it is `shown`, with the assets as they are on
 * the screen when only the spaces and lines differ that reading takes out: the
 * tester may be about to type there.
 */
export function withShownAssets(read: Finding, shown: Finding | undefined): Finding {
  const isSame = shown && cleanAssets(shown.assets).join("\n") === read.assets.join("\n");
  return isSame ? { ...read, assets: shown.assets } : read;
}

/** The fields of a finding saved before affected assets replaced them. */
const LEGACY_KEYS = ["method", "methods", "endpoint", "parameter", "host", "port", "affected"];

/**
 * Reads a stored or imported finding into the current shape. The location
 * fields of older versions become lines of `assets`, and are not kept. A
 * finding without a valid number keeps 0, for `numberFindings` to fill in
 * with the rest of its project.
 */
export function normalizeFinding(raw: StoredFinding): Finding {
  const rest: Record<string, unknown> = { ...raw };
  const legacy = legacyAssets(rest);
  for (const key of LEGACY_KEYS) delete rest[key];
  const base = createFinding(raw.projectId, { order: raw.order ?? 0 });
  const stored = Array.isArray(raw.assets) ? raw.assets : [];
  const finding: Finding = {
    ...base,
    ...(rest as Partial<Finding>),
    number: positiveInteger(raw.number),
    assets: cleanAssets([...stored.filter((a): a is string => typeof a === "string"), ...legacy]),
  };
  if (Array.isArray(raw.properties)) {
    const kept = new Set<unknown>(raw.properties);
    return { ...finding, properties: PROPERTIES.filter((key) => kept.has(key)) };
  }
  // Saved before properties could be removed: it showed the starting ones and
  // whichever others had a value.
  return {
    ...finding,
    properties: PROPERTIES.filter(
      (key) => STARTING_PROPERTIES.includes(key) || hasProperty(finding, key),
    ),
  };
}
