/** The qualitative severity scale shared by CVSS 3.1 and 4.0, highest first. */
export const SEVERITIES = ["Critical", "High", "Medium", "Low", "Info"] as const;
export type Severity = (typeof SEVERITIES)[number];

/** Open until a retest says otherwise. Any other status makes the report a retest. */
export const STATUSES = [
  "Open",
  "Fixed",
  "Partially fixed",
  "Risk accepted",
  "Not retested",
] as const;
export type FindingStatus = (typeof STATUSES)[number];

/**
 * The properties a finding may state besides its severity, status and
 * affected assets, which it always has, in the order the editor lists them.
 */
export const PROPERTIES = ["cvss", "cwe", "cve"] as const;
export type PropertyKey = (typeof PROPERTIES)[number];

export const CLASSIFICATIONS = ["Confidential", "Restricted", "Internal", "Public"] as const;
export type Classification = (typeof CLASSIFICATIONS)[number];

export type CvssVersion = "3.1" | "4.0";

/** How much the testers were told about the target before they started. */
export const APPROACHES = ["Black box", "Grey box", "White box"] as const;
export type Approach = (typeof APPROACHES)[number];

/** One row of the report's version history. */
export interface VersionEntry {
  version: string;
  /** ISO date, "2026-03-20". */
  date: string;
  author: string;
  description: string;
}

export interface Project {
  id: string;
  name: string;
  client: string;
  /** Who wrote the report: a person, a team or a company. */
  preparedBy: string;
  assessors: string;
  startDate: string;
  endDate: string;
  reportDate: string;
  classification: Classification;
  /** The document version printed on the cover and the document properties: "1.0". */
  version: string;
  /** Earlier and current versions of the document, oldest first. */
  history: VersionEntry[];
  approach: "" | Approach;
  reviewedBy: string;
  /** Prefix for finding IDs in the report, for example "F" gives F-001. */
  idPrefix: string;
  /**
   * The highest finding number known to have been given, so an ID a client may
   * have seen is never given to another finding, also when the first was deleted
   * or its file cannot be read. "Renumber findings" resets it.
   */
  lastNumber: number;
  /** Hex colour used for the report's headings and rules. */
  accent: string;
  /** Asset id of an optional logo shown on the cover. */
  logoAssetId: string | null;
  /**
   * The report's own text as one Markdown document. Each `## Heading` becomes a
   * numbered section placed before the findings: summary, scope, methodology.
   */
  body: string;
  createdAt: string;
  updatedAt: string;
  /** When a person last changed it, where that is not `updatedAt`: an AI agent has since. */
  editedAt?: string;
}

/**
 * When a tester rates a finding differently from its CVSS base score, for
 * example because of environmental context, the report states both and says why.
 */
export interface SeverityOverride {
  severity: Severity;
  reason: string;
}

export interface Finding {
  id: string;
  projectId: string;
  /**
   * The number behind the finding's ID, F-001: given when the finding is
   * created, unique in its project, changed only by "Renumber findings".
   */
  number: number;
  /** Position in the sidebar when sorted manually. */
  order: number;
  title: string;
  status: FindingStatus;
  /** A CVSS 3.1 or 4.0 vector, or a bare base score such as "5.3"; "" when unscored. */
  cvss: string;
  /** Used only when the finding has no CVSS score. */
  manualSeverity: Severity;
  override: SeverityOverride | null;
  cwe: string;
  cve: string;
  /**
   * Where the flaw is, one free-form line each, in the order written: a URL,
   * `host:port`, a component or a feature name.
   */
  assets: string[];
  /**
   * The properties this finding shows. Severity, status and assets are always there;
   * any other can be removed, and a removed one is empty in the report.
   */
  properties: PropertyKey[];
  /**
   * The write-up as one Markdown document. Each `## Heading` (Description,
   * Impact, Steps to reproduce, Remediation...) becomes a section in the report.
   */
  body: string;
  /** Private notes. Never exported to the report. */
  notes: string;
  createdAt: string;
  updatedAt: string;
  /** As in `Project`. */
  editedAt?: string;
}

/** Images pasted or uploaded into a report, referenced from Markdown as `asset:<id>`. */
export interface Asset {
  id: string;
  projectId: string;
  name: string;
  type: string;
  blob: Blob;
  width: number;
  height: number;
  createdAt: string;
}
