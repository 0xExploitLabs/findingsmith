# Research: how professionals write pentest reports

Read for this: 13 published reports in full (TCM Security, OffSec, NCC Group, Trail of Bits, Cure53, Bishop Fox, Radically Open Security, Doyensec, X41, Include Security, Securitum, Pentest Ltd, Secure Ideas), the SANS paper, the CREST guide, PTES, the OWASP WSTG reporting chapter, NCSC guidance, HackerOne and Bugcrowd report guidance, and the finding schemas of SysReptor, PwnDoc, Ghostwriter and Dradis.

## 1. Where a finding is

No report and no tool splits the location into Host, Port, Endpoint, Method and Parameter fields.
All of them use one free-form field, or none, and put the raw HTTP request in the reproduction evidence.

| Source              | Label                         | What it holds                                                                                           |
| ------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------- |
| Bishop Fox          | Affected Locations            | A list, one per line, sometimes with a kind: `Endpoint: /api/advanced_settings`, `Application: host:82` |
| NCC Group           | Component, Location           | Two short free-text fields                                                                              |
| Securitum           | Location                      | "Password reset functionality." in one finding, `wss://host/ws/liveqa/:id` in another                   |
| Pentest Ltd         | Affected Item(s)              | `report-uri.com`                                                                                        |
| TCM Security        | System                        | A host or a list of hosts                                                                               |
| Trail of Bits       | Target                        | A file or component                                                                                     |
| X41, Doyensec       | Affected Component, Component | Free text                                                                                               |
| SysReptor           | Affected Components           | A list of strings, required                                                                             |
| PwnDoc              | Affected Assets               | One string                                                                                              |
| Ghostwriter         | Affected entities             | One free-text field                                                                                     |
| HackerOne, Bugcrowd | Asset, URL/Location           | One value; URLs and parameters go in the steps                                                          |

Conclusion: one "Affected assets" list of free-form lines.

## 2. The sections of a report, in order

1. Cover: client, title, classification, date, version.
2. Document properties and version history (Radically Open Security, Doyensec, X41, Securitum, Pentest Ltd, SANS, WSTG).
3. Confidentiality statement, disclaimer, contacts (optional: TCM, Doyensec, Radically Open Security).
4. Contents.
5. Executive summary.
6. Scope and methodology.
7. Severity definitions, in the body or as an appendix.
8. Findings summary: a table of ID, title, severity and status, with counts.
9. Technical findings, most severe first.
10. Conclusion or strategic recommendations (NCC, Trail of Bits, Cure53, OffSec, CREST).
11. Appendices.

Near-universal: cover, executive summary, scope, severity definitions, findings summary, technical findings.

## 3. Report metadata

- Radically Open Security prints "Document Properties": client, title, targets, version, pentester, authors, reviewed by, approved by, and a version table (version, date, author, description). SANS recommends the same plus classification.
- TCM's cover: client, title, "Business Confidential", date, project number, version.
- Securitum's cover: scope, date, retest date, auditors, document version, "Confidential".
- The approach (black box, grey box, white box) is stated in the scope prose or an overview table, never on the cover.

## 4. Inside a finding

The shared order of the write-up: Description, Impact, Steps to reproduce with evidence, Recommendation, References.

- Description is sometimes two parts: a general one and the specifics of this instance.
- Impact is its own section at NCC, Radically Open Security, Doyensec, Include Security and OffSec.
- Reproduction is named "Reproduction Steps", "Steps to Reproduce", "Evidence" or "Proof of Concept"; it is one section, not two.
- The fix is "Recommendation" most often, "Remediation" at TCM, OffSec and Doyensec.
- Optional: prerequisites or an exploit scenario (Securitum, Trail of Bits), and a retest block at the end (NCC "Retest Results", Radically Open Security "Update").

## 5. Severity

- Every report prints a band: Critical, High, Medium, Low, Informational.
- CVSS vector and score per finding: only Pentest Ltd among the reports, but all four tools carry it. NCSC: the band is required, CVSS may be added and cannot replace it.
- Two-factor ratings (likelihood and impact, severity and difficulty) appear at NCC, Trail of Bits, TCM and Doyensec.
- CWE is in the finding header only at X41. No report lists an OWASP Top 10 category per finding. CVE appears only for known vulnerabilities.
- Informational findings stay in the same list at the lowest band.

## 6. IDs, order and status

- IDs carry a prefix and are stable: `IPT-001`, `TOB-ARGO-001`, `TLP-01-001`, `MLL-024`. They are given when the finding is found and never renumbered; NCC prints 004, 010, 002 in that order.
- Order: severity, highest first, in most reports.
- Status appears when a retest happened: in the finding header and the summary table, plus a note in the finding. Values seen: Fixed, Resolved, Partially resolved, Closed, Not retested, Accepted.

## 7. The executive summary

Good ones hold: what was tested, when and how; the overall posture in one line; counts by severity; the key findings in prose with their IDs; strengths; limitations; strategic recommendations.

## 8. What practitioners ask of a tool

Ranked by how often it came up in practitioner threads and tool issue trackers:

1. A library of pre-written findings is the main time saver.
2. Inserted text must be easy to tailor; "every finding is the same copy paste" is the top complaint about libraries.
3. Write as you test, polish later.
4. Client data must stay local.
5. Too many fields per finding is a named pain.
6. Screenshots should tell a story: ordered, captioned.
7. Retest tracking with statuses beyond "done".
8. Keep it simple: Markdown, image paste, tables, dark mode.

## 9. How other tools lay out the work

- SysReptor: a sidebar lists report sections, then findings, each with a status. A new finding opens a template picker that searches titles and tags. A finding can be saved back as a template. The PDF sits on a separate publish page with warnings.
- PwnDoc: sidebar with general information, findings by severity and custom sections. The vulnerability database is a list with filters for category and type.
- PlexTrac: adding from the library is a two-pane picker with checkboxes and a basket; affected assets are a tab of the finding, away from the prose.
- Ghostwriter: adding a library finding makes a local copy.
- AttackForge links library entries instead of copying, so one edit changes every report. Avoid.

## Sources

- https://pentest-standard.readthedocs.io/en/latest/reporting.html
- https://wstg.owasp.org/v4.2/5-Reporting/
- https://github.com/hmaverickadams/TCM-Security-Sample-Pentest-Report
- https://www.offsec.com/reports/sample-penetration-testing-report.pdf
- https://github.com/juliocesarfort/public-pentesting-reports
- https://www.giac.org/paper/gpen/2164/writing-penetration-testing-report/119556
- https://www.crest-approved.org/wp-content/uploads/2022/04/CREST-Penetration-Testing-Guide-1.pdf
- https://www.ncsc.gov.uk/guidance/penetration-testing
- https://docs.hackerone.com/en/articles/8475116-quality-reports
- https://docs.bugcrowd.com/researchers/reporting-managing-submissions/reporting-a-bug/
- https://docs.sysreptor.com/designer/findings
- https://docs.sysreptor.com/finding-templates/create-finding
- https://github.com/pwndoc/pwndoc/blob/main/docs/audits.md
- https://www.ghostwriter.wiki/features/findings-library.md
- https://docs.plextrac.com/plextrac-documentation/product-documentation/content-library/writeupsdb/adding-to-a-report.md
- https://github.com/GhostManager/Ghostwriter/issues/242
