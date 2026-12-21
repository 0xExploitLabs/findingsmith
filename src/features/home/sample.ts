import { readCvss } from "../../domain/cvss";
import type { FindingStatus, Severity } from "../../domain/types";
import { splitSections } from "../../markdown/sections";
import type { VersionEntry } from "./ReportPages";
import type { ContentsEntry, ReportParties } from "./ReportSheet";

/*
 * The one project the landing page shows, in the app and as printed pages.
 * Nothing here is stored: it is only drawn.
 */

export interface SampleFinding {
  ref: string;
  title: string;
  severity: Severity;
  /** The CVSS 3.1 base score. */
  score: number;
  status: FindingStatus;
  asset: string;
}

export const SAMPLE_FINDINGS: SampleFinding[] = [
  {
    ref: "F-001",
    title: "SQL injection in the login form",
    severity: "Critical",
    score: 9.8,
    status: "Open",
    asset: "POST https://app.example.com/login",
  },
  {
    ref: "F-002",
    title: "Stored cross-site scripting in order notes",
    severity: "High",
    score: 8.7,
    status: "Open",
    asset: "https://app.example.com/orders/{id}/notes",
  },
  {
    ref: "F-003",
    title: "Password reset tokens never expire",
    severity: "High",
    score: 7.5,
    status: "Open",
    asset: "https://app.example.com/reset",
  },
  {
    ref: "F-004",
    title: "Invoices of other customers can be read",
    severity: "Medium",
    score: 6.5,
    status: "Open",
    asset: "GET https://app.example.com/api/invoices/{id}",
  },
  {
    ref: "F-005",
    title: "Session cookie set without the Secure flag",
    severity: "Medium",
    score: 5.4,
    status: "Open",
    asset: "app.example.com",
  },
  {
    ref: "F-006",
    title: "No rate limit on the login form",
    severity: "Medium",
    score: 5.3,
    status: "Open",
    asset: "POST https://app.example.com/login",
  },
  {
    ref: "F-007",
    title: "Server version shown in response headers",
    severity: "Low",
    score: 3.7,
    status: "Open",
    asset: "app.example.com:443",
  },
];

/* The report as printed pages. */
export const SAMPLE_PARTIES: ReportParties = {
  client: "Northwind Traders",
  name: "External web application test",
  preparedBy: "Kestrel Security",
  classification: "Confidential",
};
/** The colour a new project's report starts with. */
export const SAMPLE_ACCENT = "#036877";
export const SAMPLE_COUNTS: Partial<Record<Severity, number>> = {};
for (const { severity } of SAMPLE_FINDINGS) {
  SAMPLE_COUNTS[severity] = (SAMPLE_COUNTS[severity] ?? 0) + 1;
}
export const SAMPLE_PARTICULARS: [string, string][] = [
  ["Prepared for", "Northwind Traders"],
  ["Prepared by", "Kestrel Security"],
  ["Assessors", "R. Okafor, M. Lindqvist"],
  ["Assessment period", "2 to 13 March 2026"],
  ["Report date", "20 March 2026"],
  ["Version", "1.0"],
];
export const SAMPLE_CONTENTS: ContentsEntry[] = [
  { num: "1", label: "Executive summary", page: 4 },
  { num: "2", label: "Scope and methodology", page: 4 },
  { num: "3", label: "Findings summary", page: 5 },
  { num: "4", label: "Detailed findings", page: 6 },
  { num: "F-001", label: "SQL injection in the login form", page: 6, finding: true },
  { num: "F-002", label: "Stored cross-site scripting in order notes", page: 7, finding: true },
  { num: "F-003", label: "Password reset tokens never expire", page: 8, finding: true },
  { num: "F-004", label: "Invoices of other customers can be read", page: 9, finding: true },
  { num: "F-005", label: "Session cookie set without the Secure flag", page: 9, finding: true },
  { num: "F-006", label: "No rate limit on the login form", page: 10, finding: true },
  { num: "F-007", label: "Server version shown in response headers", page: 10, finding: true },
  { num: "5", label: "Conclusion", page: 11 },
  { num: "A", label: "Appendix A. Severity rating", page: 12 },
];

/* The finding. */
export const SAMPLE_TITLE = "SQL injection in the login form";
export const SAMPLE_VECTOR = "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H";
export const SAMPLE_ASSETS = ["POST https://app.example.com/login (username)"];
export const SAMPLE_WEAKNESS = "CWE-89";
export const SAMPLE_BODY = `## Description

The login form builds its SQL query by joining user input into the query text, so anything typed into \`username\` runs as SQL. No account is needed to reach it.

## Steps to reproduce

1. Open the login page.
2. Enter \`admin'--\` as the username, and any password.
3. Submit the form. The response is the admin dashboard.

## Evidence

\`\`\`http
POST /login HTTP/1.1
Host: app.example.com
Content-Type: application/x-www-form-urlencoded

username=admin'--&password=x
\`\`\`

The server answers \`302 Found\` and sets a session cookie for the \`admin\` account.

## Impact

Anyone on the internet can sign in as any user, read and change every record in the database, and take over the administrator account.

## Remediation

Use **parameterised queries** for every database call, and never build SQL from request data. Give the application's database user only the rights it needs.
`;

/* What the finding's page is set from: its score, and its write-up section by section. */
const vector = readCvss(SAMPLE_VECTOR);
export const SAMPLE_SCORE = vector.ok ? vector.cvss : null;
export const SAMPLE_SECTIONS = splitSections(SAMPLE_BODY);

/* Document properties, executive summary and findings summary. */
export const SAMPLE_PROPERTIES: [string, string][] = [
  ["Client", "Northwind Traders"],
  ["Title", "External web application test"],
  ["Version", "1.0"],
  ["Classification", "Confidential"],
  ["Report date", "20 March 2026"],
  ["Testing period", "2 to 13 March 2026"],
  ["Approach", "Grey box"],
  ["Prepared by", "Kestrel Security"],
  ["Assessors", "R. Okafor, M. Lindqvist"],
  ["Reviewed by", "A. Brandt"],
];
export const SAMPLE_VERSIONS: VersionEntry[] = [
  {
    version: "0.1",
    date: "17 March 2026",
    author: "R. Okafor",
    description: "First draft",
  },
  {
    version: "1.0",
    date: "20 March 2026",
    author: "A. Brandt",
    description: "Issued to client",
  },
];
export const SAMPLE_SUMMARY: string[] = [
  "Kestrel Security tested the external web application of Northwind Traders from 2 to 13 March 2026, with a standard user account. The test found one critical flaw: the login form is open to SQL injection, which lets an attacker sign in as any user, including the administrator, and read or change every record in the database.",
  "Two further findings are rated high: stored cross-site scripting in order notes, and password reset tokens that never expire. Three medium and one low finding complete the picture. Overall the application is not safe to run in its current state until the critical and high findings are fixed. Most fixes are small and can be made within days.",
];
