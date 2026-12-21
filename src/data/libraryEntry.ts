/**
 * What a library entry is: its kind of test, its category and its fields.
 * Kept apart from the entries themselves, so the screens that only need the
 * shape load without the library's text.
 */

export const LIBRARY_CATEGORIES = [
  "Injection",
  "Cross-site scripting",
  "Access control",
  "Authentication",
  "Cryptography",
  "SSRF",
  "Configuration",
  "Information disclosure",
  "Business logic",
  "API",
  "Client-side",
  "Transport security",
  "Infrastructure",
  "Patching",
  "Wireless",
  "Active Directory",
  "Cloud",
  "Mobile",
] as const;

export type LibraryCategory = (typeof LIBRARY_CATEGORIES)[number];

/** The kind of test a finding comes from: the first level of the library, above its category. */
export const LIBRARY_KINDS = [
  "Web",
  "API",
  "Network",
  "Active Directory",
  "Cloud",
  "Mobile",
] as const;

export type LibraryKind = (typeof LIBRARY_KINDS)[number];

export interface LibraryEntry {
  id: string;
  title: string;
  kind: LibraryKind;
  category: LibraryCategory;
  cwe: string;
  owasp: string;
  vector: string;
  tags: string[];
  description: string;
  impact: string;
  remediation: string;
  references: string;
}

/**
 * The finding document a template starts from, in the order of a blank one.
 * The steps are left for the tester, since only they know where the flaw is
 * and the exact requests.
 */
export function libraryBody(entry: LibraryEntry): string {
  return `## Description

${entry.description.trim()}

## Impact

${entry.impact.trim()}

## Steps to reproduce

1. 

## Remediation

${entry.remediation.trim()}

## References

${entry.references.trim()}
`;
}
