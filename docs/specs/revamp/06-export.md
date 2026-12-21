# Preview and export, checks, PDF polish (task T7)

The last step of a report: look at it, fix what it still lacks, download it.
Builds on T3, T4 and T5.

## Scope

`src/features/report/*`, and visual polish in `src/pdf/*`.
The PDF's structure was set by T3; this task does not change its page order or data.

## The screen

```
+------------------------------------------------+--------------------+
| Project / Preview and export     [Download PDF]|  Checks | Design   |
+------------------------------------------------+--------------------+
|                                                |  3 to review       |
|        +--------------------------+            |  ○ Executive ...   |
|        |                          |            |  ○ F-003 needs ... |
|        |        page 1            |            |  ✓ Prepared by ... |
|        |                          |            |                    |
|        +--------------------------+            |                    |
|                                                |                    |
|   [-] 100% [+]   Page 3 of 14                  |                    |
+------------------------------------------------+--------------------+
```

- The "Details | PDF" tabs go: report details and preview are separate places in the sidebar now.
- **Centre.** The PDF, page by page, on a neutral canvas, centred, with a soft page edge. A small floating bar holds zoom (fit width, 100%, plus and minus) and "Page 3 of 14".
- **It keeps its place.** The preview rebuilds after an edit elsewhere without jumping back to page one, and shows the last good render with a thin progress line while the new one is made. No blank flash.
- **Jump to a finding.** Clicking a check that names a finding goes to that finding's editor. A "Preview" action in a finding's menu opens this screen scrolled to that finding's page, using the page map the renderer already builds.
- **Download PDF** is the one primary button, in the top bar. The file name is shown beside it and is the report title, made safe, as today. While the file is built the button shows progress and cannot be pressed twice.

## Rail: Checks

The first tab, since it is what stands between the tester and sending.

- A count at the top: "3 to review", or "Ready to send" with a tick.
- Open checks first, each a link to the place that fixes it, with the field focused where that is possible. Passed checks below, muted, folded behind "5 passed".
- The checks, in `src/features/report/checks.ts`:
  - Client is set. Prepared by is set. Report date is set. Testing period is set.
  - Executive summary is written. Scope is written.
  - Each finding: has a title, a write-up, remediation, affected assets, and a CVSS score when CVSS is on. One line per finding, naming what it lacks, as today.
  - A finding rated differently from its CVSS score has a reason.
  - No section still holds only its template text, such as the example scope row `https://app.example.com`.
  - No leftover marker in the text: `TODO`, `TBD`, `XXX`, `[placeholder]`, `lorem ipsum`. The check names the finding or section and quotes the line.
  - A screenshot that failed to load.
  - In a retest report, findings still "Not retested" are listed as a notice, not an error.
- Checks never block the download.

## Rail: Design

Only what changes how the PDF looks: the colour, with the swatches and the custom picker, and the logo.
"Prepared by", "Classification" and "ID prefix" leave this panel; they live in the report details rail since T5.
A line at the bottom: "The PDF is made in this browser. Private notes are never included."

## PDF polish

Look at the PDF at 100% beside two of the published reports named in [00-research.md](00-research.md) and fix what reads as less finished. At least:

- **Document properties page.** Set as a proper table with a clear label column, in the same style as the finding header rows.
- **Findings summary.** Row height, alignment of the ID, severity pill and score columns; the table breaks across pages with its header repeated and no orphaned row.
- **Finding header.** The affected assets list aligns with the Weakness and CVE rows; a list longer than eight lines sets in two columns; a long URL wraps at slashes, never mid-word where avoidable.
- **Running header and footer.** Client and report title on the left, classification on the right, "Page 6 of 14" in the footer with the author. Not on the cover.
- **Evidence.** A screenshot is never split from its caption, a code block's label stays with its first lines, and an image is scaled to the column without upscaling.
- **Contents.** Findings listed under "Detailed findings" with their IDs and severity, dot leaders, right-aligned page numbers, all linked.
- **Type.** Consistent sizes for section, subsection and body across the document; no widow of a heading at the foot of a page.

Each of these gets a browser test that reads the downloaded PDF, in the style of the existing PDF tests, where it can be checked from text and page positions.

## Done when

- The preview holds its page while the report changes and never flashes blank.
- Every open check links to its fix, and a report with all checks passed reads "Ready to send".
- A leftover `TODO` in any finding is listed with its line.
- The design tab holds only colour and logo.
- The downloaded PDF has repeated table headers, running headers with page x of y, linked contents, and no split screenshot and caption.
- Works at 1440, 1024 and 390 wide, in both themes.
