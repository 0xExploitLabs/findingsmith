import { type LegacyLocation, legacyAssets } from "./legacy";
import {
  APPROACHES,
  CLASSIFICATIONS,
  type Finding,
  PROPERTIES,
  type Project,
  type PropertyKey,
  SEVERITIES,
  type SeverityOverride,
  STATUSES,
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

/*
 * A record can come from a file that somebody else made. Whatever is in it, what
 * is read out of it has the types the app draws: one wrong field would leave the
 * whole page blank, every time it is opened.
 */

const text = (value: unknown, or = ""): string => (typeof value === "string" ? value : or);
const time = (value: unknown, or: string): string =>
  Number.isNaN(Date.parse(text(value))) ? or : text(value);
const oneOf = <T extends string>(values: readonly T[], value: unknown, or: T): T =>
  values.find((v) => v === value) ?? or;

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/** When a person last changed a record, where the record says so. */
const editedAt = (value: unknown) =>
  value === undefined ? {} : { editedAt: time(value, new Date(0).toISOString()) };

/** Reads a stored or imported project. A field that is missing, or is not what it should be, gets its default. */
export function normalizeProject(raw: Partial<Project> & { id: string; name: string }): Project {
  const base = createProject(text(raw.name));
  return {
    ...raw,
    id: raw.id,
    name: base.name,
    client: text(raw.client),
    preparedBy: text(raw.preparedBy),
    assessors: text(raw.assessors),
    startDate: text(raw.startDate),
    endDate: text(raw.endDate),
    reportDate: text(raw.reportDate, base.reportDate),
    classification: oneOf(CLASSIFICATIONS, raw.classification, base.classification),
    version: text(raw.version, base.version),
    history: Array.isArray(raw.history) ? raw.history.map(versionEntry) : [],
    approach: oneOf<Project["approach"]>(APPROACHES, raw.approach, ""),
    reviewedBy: text(raw.reviewedBy),
    idPrefix: text(raw.idPrefix, base.idPrefix),
    lastNumber: positiveInteger(raw.lastNumber),
    accent: HEX_COLOR.test(text(raw.accent)) ? text(raw.accent) : base.accent,
    logoAssetId: text(raw.logoAssetId) || null,
    body: text(raw.body, base.body),
    createdAt: time(raw.createdAt, base.createdAt),
    updatedAt: time(raw.updatedAt, base.updatedAt),
    ...editedAt(raw.editedAt),
  };
}

function versionEntry(raw: Partial<VersionEntry>): VersionEntry {
  return {
    version: text(raw?.version),
    date: text(raw?.date),
    author: text(raw?.author),
    description: text(raw?.description),
  };
}

function severityOverride(raw: unknown): SeverityOverride | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { severity, reason }: Partial<Record<keyof SeverityOverride, unknown>> = raw;
  const known = SEVERITIES.find((s) => s === severity);
  return known ? { severity: known, reason: text(reason) } : null;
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
  const base = createFinding(raw.projectId, { order: Number.isFinite(raw.order) ? raw.order : 0 });
  const stored = Array.isArray(raw.assets) ? raw.assets : [];
  const finding: Finding = {
    ...base,
    ...rest,
    id: raw.id,
    projectId: raw.projectId,
    order: base.order,
    number: positiveInteger(raw.number),
    title: text(raw.title),
    status: oneOf(STATUSES, raw.status, base.status),
    cvss: text(raw.cvss),
    manualSeverity: oneOf(SEVERITIES, raw.manualSeverity, base.manualSeverity),
    override: severityOverride(raw.override),
    cwe: text(raw.cwe),
    cve: text(raw.cve),
    body: text(raw.body, base.body),
    notes: text(raw.notes),
    createdAt: time(raw.createdAt, base.createdAt),
    updatedAt: time(raw.updatedAt, base.updatedAt),
    ...editedAt(raw.editedAt),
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
