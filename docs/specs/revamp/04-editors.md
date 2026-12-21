# Finding editor and report details editor (task T5)

The two writing screens. They share one layout: the text in the centre, everything that describes it in a rail on the right.
Builds on T3 (the data) and T4 (primitives, top bar, rail).

## Scope

`src/features/finding/*`, `src/features/doc/*`, `src/features/workspace/ProjectPage.tsx`, and the editor's styles.
The Markdown editor's behaviour (`src/features/editor/*`) stays: live preview, slash menu, tables, paste, code blocks. Only its typography and spacing change.

## Finding editor

```
+-------------------------------------------+---------------------+
| Project / F-001   < >      [notes] [...]  |  Details | Notes    |
+-------------------------------------------+---------------------+
|                                           |  Severity           |
|   SQL injection in the login form         |  [Critical]  9.8    |
|                                           |  CVSS:3.1/AV:N/...  |
|   Description                             |  [Calculator]       |
|   The login form builds its SQL query ... |                     |
|                                           |  Status             |
|   Impact                                  |  ( ) Open           |
|   ...                                     |                     |
|                                           |  Affected assets    |
|   Steps to reproduce                      |  POST /login        |
|   1. ...                                  |  + Add asset        |
|                                           |                     |
|   + Summary  + Prerequisites  + Retest    |  Classification     |
|                                           |  CWE-89             |
|                                           |  + CVE              |
|                                           |                     |
|                                           |  Readiness          |
|                                           |  ✓ Title            |
|                                           |  ○ Remediation      |
+-------------------------------------------+---------------------+
```

### Centre

- The title, 24px, then the write-up. Nothing else sits between them: the first section's heading is within the first 200px of the page.
- The column is 720px at most, centred in the space left of the rail.
- Section headings are 17px semibold with 28px above and 8px below. Body text is 15px on 26px. The gap between an empty section's heading and its hint is the same as for a written one, so the page does not jump when text is typed.
- An empty section shows its hint in the faint ink, as today.
- Under the write-up, the optional sections that are not there yet, as ghost buttons: "+ Summary".
- A section outline appears on the left edge of the content when the write-up is longer than the window: the section names, the one in view marked, each a jump link. It hides below 1280px wide.

### Rail: Details

One tab, in this order. Each group is a `RailSection`.

1. **Severity.**
   - The severity as a badge that opens the menu of five bands. When a CVSS score sets it, "from CVSS" follows; when overridden, "adjusted from High" with "Reason" and "Use CVSS", as today.
   - The CVSS field: the vector or bare score in mono, wrapping, with the score it works out to beside it and "Not a valid vector or score" under it when it is not. A "Calculator" button opens the calculator.
   - Removing CVSS from the finding is in the group's menu; adding it back is a "+ CVSS" button. The rules for what removing does stay as today.
2. **Status.** A select with the five statuses, each with its icon.
3. **Affected assets.** The list from T3, one asset per row in mono: Enter adds, Backspace on an empty row removes, a multi-line paste adds every line, long values wrap. The empty state shows one example row, `https://app.example.com/login`, in the faint ink.
4. **Classification.** CWE and CVE as rows when set, each removable; "+ CWE" and "+ CVE" when not. A CWE links to its page on cwe.mitre.org from an icon beside the field.
5. **Readiness.** What the report needs from this finding, as a checklist: title, write-up, remediation, affected assets, CVSS score when CVSS is on. Done lines are ticked and muted. When all are done the group reads "Ready for the report" on one line.

The top bar shows the same readiness in short form beside the ID: a tick, or "Needs 2".

### Rail: Notes

The private notes, as a second tab of the rail in place of today's separate side panel.
A line under the tab reads "Never in the report".
The tab shows a dot when notes exist.

### Top bar actions

Previous and next finding (Alt+Up, Alt+Down), the finding menu (duplicate, save to library, delete) and the rail toggle (Ctrl/Cmd+.).
"Save to library" is wired by T6; leave the menu ready to take the item.

### CVSS calculator

Restyle to the tokens. Each metric is a segmented row; the score and band update as values change; "Use this vector" is the one primary button.
It opens as a dialog on a narrow window and as a popover anchored to the rail on a wide one.

### Narrow windows

Below 1100px the rail is a sheet opened by the rail toggle, and a one-line summary sits under the title: severity badge, score, status, the first asset and "+2" when there are more. Tapping it opens the sheet.

## Report details editor

The same layout.

### Centre

The report's title, then the report's text: executive summary, scope, methodology and whatever else the tester adds.
The optional sections are offered under it as in a finding.
Arriving from a section link in the sidebar scrolls to that section.

### Rail: Details

All of the report's metadata lives here and nowhere else. T7 removes the duplicates from the preview screen.

1. **Engagement.** Client, Testing period (start and end dates), Approach (Black box, Grey box, White box, or unset).
2. **Document.** Report date, Version, Classification, Finding ID prefix.
3. **People.** Prepared by, Assessors, Reviewed by.
4. **Version history.** Rows of version, date, author and description. "Add version" appends a row with today's date and the next version number. Rows can be removed.

Every field shows an example value while empty: "Northwind Traders Ltd", "A. Okafor, M. Lindqvist".
Dates use one date control, restyled, that works by keyboard.

## Shared details

- Moving between findings swaps the content at once: no fade through empty, the rail keeps its tab and scroll group states, the write-up starts at the top.
- A new finding focuses its title. Enter in the title moves to the first section.
- The save state is in the sidebar's footer; the editors show nothing of their own.
- Rail groups remember whether they are folded, per browser.

## Done when

- At 1440 by 900, a finding opened from the library shows its title, its full Description and the start of Impact without scrolling, and every property in the rail.
- Every property can be set by keyboard alone, and the tab order runs title, write-up, then the rail.
- The rail folds and unfolds with the button and Ctrl/Cmd+., and stays that way after a reload.
- Private notes open as a tab and never reach the PDF.
- The report's metadata is all in the report details rail.
- At 390 wide the summary line and the sheet replace the rail.
- The browser tests for properties, severity, the calculator and notes pass against the new layout.
