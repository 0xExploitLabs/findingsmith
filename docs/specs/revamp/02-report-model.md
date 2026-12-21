# Report model (task T3)

Make the data and the PDF follow the structure professionals use.
The evidence is in [00-research.md](00-research.md).
This task changes data, domain logic and the PDF. It changes screens only as far as they need to keep working; their redesign is T4 to T7.

## Finding

### Fields

In `src/domain/types.ts`:

- Remove `methods`, `endpoint`, `parameter`, `host`, `port` and `affected`, with `METHODS` and `Method`.
- Add `assets: string[]`: the affected assets, one free-form line each, in the order written. A line is a URL, `host:port`, a component or a feature name: `https://app.example.com/login`, `10.0.4.12:445`, `Password reset`.
- Add `number: number`: the stable number behind the finding's ID. Positive integer, unique within the project.
- `PROPERTIES` becomes `["cvss", "cwe", "cve"]`. Severity, status and affected assets are always part of a finding and are not in the list.
- A new finding starts with `properties: ["cvss"]`. CWE and CVE are added from the picker, or arrive with a library entry.
- `STATUSES` becomes `["Open", "Fixed", "Partially fixed", "Risk accepted", "Not retested"]`.

### Stable IDs

- A finding's ID is `<prefix>-<number padded to 3 digits>`: `F-001`. One function in `src/domain` builds it; the sidebar, overview, editor, search, checks and PDF all call it. Today the ID is the position in the severity order, computed in `Workspace.tsx` and again in `src/pdf/Report.tsx`.
- A new finding gets the highest number in the project plus one. A duplicate gets a new number. Deleting leaves a gap.
- Findings are still listed and printed most severe first: severity, then CVSS score, then number.
- The project menu gains "Renumber findings": after a confirmation it numbers them 1..n in the current severity order. This is the only thing that changes a number.

### Migration

A finding saved or exported before this change opens with nothing lost.

- `assets` is built, in this order and without duplicates, from:
  1. the endpoint, with its methods in front when it had any: `GET, POST https://app.example.com/login`. When a parameter was set it follows in parentheses: `POST /login (username)`. A parameter without an endpoint becomes its own line: `Parameter: username`.
  2. the host, with `:port` when it had one. A port without a host becomes `Port 443`.
  3. each non-empty line of the old `affected`.
- `properties` keeps only the keys that still exist.
- `number`: findings without one are numbered together, per project, in the severity order they had, so every ID printed before stays the same apart from the padding (`F-03` becomes `F-003`). This happens where a project's findings are loaded and where a project file is imported, since it needs all of a project's findings at once.
- The old keys are not written back.

Unit tests cover: an old finding with every legacy field, one with only a port, one with only a parameter, a project with mixed numbered and unnumbered findings, and a project file exported by the current version.

### Sections

The blank finding and `libraryBody` use this template:

```
## Description

## Impact

## Steps to reproduce

1.

## Remediation

## References
```

Offered under the write-up until present: Summary, Prerequisites, Proof of concept, Retest results.
Existing findings keep whatever sections they have; the hints for "Summary" and "Proof of concept" stay.
The hint for "Steps to reproduce" says that requests, responses and screenshots belong there.

### What a finding still needs

`findingGaps` also reports "affected assets" when the list is empty.

## Project

### Fields

Add to `Project`:

- `version: string`, the document version, `"1.0"` for a new project.
- `history: { version: string; date: string; author: string; description: string }[]`, empty for a new project.
- `approach: "" | "Black box" | "Grey box" | "White box"`.
- `reviewedBy: string`.

`normalizeProject` gives old projects the defaults.

### Sections

The starting document keeps Executive summary, Scope and Methodology.
Offered until present: Limitations, Strategic recommendations, Conclusion, Confidentiality statement, Disclaimer.
Adding "Confidentiality statement" or "Disclaimer" inserts standard wording the tester can edit, not an empty section:

- Confidentiality statement: "This document is the property of the client named on its cover and of the authors. It contains information about security weaknesses and must be shared only with those who need it to act on the findings."
- Disclaimer: "A penetration test is a snapshot in time. The findings reflect what could be assessed within the agreed scope and time, and do not guarantee that no other weaknesses exist."

## The PDF

Page order, in `src/pdf/Report.tsx`:

1. **Cover.** As today, plus the document version beside the report date.
2. **Document properties.** A new page. A two-column table of what is set, in this order: Client, Title, Version, Classification, Report date, Testing period, Approach, Prepared by, Assessors, Reviewed by. Empty values are left out. Then "Version history" as a table (Version, Date, Author, Description) when it has rows. Then the Confidentiality statement and the Disclaimer sections when the report has them: they print here, unnumbered, and not again later.
3. **Contents.**
4. **Executive summary** with the risk overview, as today.
5. **The other sections** in the order written: scope, methodology, limitations.
6. **Findings summary.** The existing overview table: ID, title, severity. A CVSS column when at least one finding has a score. A Status column when the report is a retest.
7. **Detailed findings**, one section each:
   - the ID and the severity pill, then the title;
   - the severity box as today: the CVSS score and vector when scored, the band alone when not, the adjustment note when overridden;
   - "Affected assets": the list, one per line in the mono face; left out when empty;
   - "Weakness" (CWE, linked) and "CVE" rows when set;
   - the sections of the write-up in the order written.
8. **Closing sections.** A section titled Conclusion or Strategic recommendations prints after the findings.
9. **Appendix A. Severity ratings**, as today.

A report is a retest when any finding has a status other than Open.
Only then is the status printed: in the summary table and in each finding's severity box. A first report does not print "Status: Open" eleven times.

The PDF's finding header replaces the Endpoint, Parameter, Host and Port rows with the one list.

## Screens, only as far as needed

- `FindingEditor.tsx`: the Endpoint, Parameter, Host, Port and Affected rows give way to one "Affected assets" row: a list where Enter adds a line, Backspace on an empty line removes it, and pasting several lines adds them all. Keep the current row styling; T5 redesigns the editor.
- Report details and the PDF's settings panel: add inputs for the new project fields next to the ones that exist, in the current style. T5 and T7 move and restyle them.
- The landing page's sample (`src/features/home/sample.ts`, `ReportSheet.tsx`) shows a finding as the PDF prints it: update it to the new header.
- Search, the sidebar and the overview show the stable ID.

## Done when

- A project exported from the current production build imports, shows the same IDs (padded), lists every old location under "Affected assets", and prints them in the PDF.
- A new finding has the five sections, an empty assets list and a CVSS row.
- Deleting `F-002` of three leaves `F-001` and `F-003`; "Renumber findings" makes them `F-001` and `F-002`.
- A report with every finding Open prints no status; setting one to Fixed adds the Status column and the status line.
- The PDF has the document properties page, and prints the confidentiality statement there when the report has one.
- Unit tests cover the migration; browser tests cover the assets list, stable IDs, the retest rule and the document properties page, read from the downloaded PDF as the existing tests do.
