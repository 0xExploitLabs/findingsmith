# Workspace shell, sidebar and overview (task T4)

Build the design foundation from [01-design-system.md](01-design-system.md), then the frame every project screen sits in.
T5, T6 and T7 build on what this task leaves in `src/ui/primitives.tsx` and the stylesheet.

## Scope

- `src/ui/primitives.tsx`, the stylesheet's tokens and app-wide rules.
- `src/features/workspace/Workspace.tsx`, `Sidebar.tsx`, `ProjectHome.tsx`, `QuickSwitcher.tsx`.
- The top bar shared by the finding editor, report details and preview screens: build it here as one component and mount it on all three, leaving their bodies alone.

Not in scope: the bodies of the finding editor, report details, library and preview screens.

## Foundation

- Settle the tokens and restyle the primitives as the design system says. Add `Rail`, `RailSection`, `PropertyRow`, `Tabs`, `Tooltip`, `EmptyState`, `Badge` and the shared `TopBar`.
- Remove Instrument Serif, the pixel field, pixel corners and tilt cards from everything under `src/features/workspace`, `finding`, `report`, `library` and `doc`. They stay available to the landing and projects pages.
- T5 to T7 run in parallel after this. Leave the primitives documented by their props and one usage each, so those tasks do not need to invent variants.

## Sidebar

The sidebar shows the report's shape, top to bottom, the way its contents page does.

```
[<] Projects                      [fold]
External web application test
Northwind Traders
[ Search                     Ctrl K ]

Overview

REPORT
  Report details
    Executive summary
    Scope
    Methodology

FINDINGS  7                    [sort] [+]
  ● F-001  SQL injection in the login form
  ● F-004  Stored cross-site scripting in ...
  ● F-002  Session cookie set without ...

--------------------------------------
Library
Preview and export               2
--------------------------------------
Saved                          [theme]
```

- Flush, full height, 256px, right border, the page's surface colour one step down.
- Header: back to projects, the project's name in 13px semibold (two lines at most), the client under it when set.
- Search opens the palette.
- **Overview** goes to the project overview.
- **Report details** goes to the report details editor. Under it, the `##` sections of the report's text as indented links that open the editor scrolled to that section. They update as headings are added, renamed or removed.
- **Findings**: the count, a sort menu (severity, ID, manual order, as today) and a new-finding button whose menu offers "From the library" and "Blank finding".
- A finding row is one line, 28px: severity dot, ID in mono, title truncated. On the right, in the faint ink: a status icon when the status is not Open, and a small hollow marker when the finding still needs something. The tooltip says what: "Needs remediation and a CVSS score".
- The open finding's row is marked with the surface colour and a 2px accent bar, not a different shape.
- The severity filter chips above the list stay, restyled as a single segmented row of counts. Clicking one filters; clicking it again clears.
- Drag to reorder stays when the sort is manual.
- Empty list: one line, "No findings yet", and the two actions. No illustration.
- **Library** opens the library. **Preview and export** opens the PDF screen and carries the number of checks to review as a badge.
- Footer: the save state ("Saved", "Saving", "Not saved" with a retry) and the theme toggle.
- Folded, the sidebar is a 48px rail of icons with tooltips: search, overview, report details, findings (opens a popover list), library, preview. The fold state is remembered, as today.
- Scrolling: only the findings list scrolls. With 200 findings the header, the report group and the bottom links stay in place.

## Top bar

44px, on every project screen.

- Left: a breadcrumb. `Project name / Overview`, `Project name / Report details`, `Project name / F-001`. The project name links to the overview. On a finding, previous and next arrows follow the breadcrumb.
- Right: the screen's own actions, passed in by the screen, then the rail toggle where the screen has a rail.
- On a phone the sidebar's drawer button sits at the far left.

## Project overview

The page that answers: where does this report stand, and what is next.

- No banner, no pixel field. The page starts with the project's name as a 24px title, and one line of meta: client, testing period, "edited 5 minutes ago". A menu holds rename, duplicate, export project file, renumber findings and delete.
- **Severity.** One row: the five counts as figures with their labels, and under them a single proportional bar in the severity colours. Zero counts are shown and muted.
- **Findings.** A table, most severe first: ID, title, severity, CVSS score, status, and a readiness marker. A row opens the finding. Above it, the count and the two add actions. The table is the only primary content on the page; it takes the full column width, up to 960px.
- **Report.** A compact panel beside or under the table: what the report still needs, as a short checklist drawn from the same checks the preview screen lists, each line a link to the place that fixes it, and "Preview and export" as the action. When nothing is open it says the report is ready.
- **Empty project.** In place of the table: a short heading, two actions ("Add from the library", "Blank finding") and six starter findings from the library as plain rows. The shortcut for the library is shown beside its button.

## Search palette

Restyled to the tokens. It lists findings by ID and title, the report's sections, and commands with their shortcuts. Behaviour stays as it is.

## Done when

- No italic serif, pixel art or floating card is left on any project screen.
- The sidebar lists the report's sections and they open the editor at that section.
- A finding row shows its ID, severity, status when not Open, and whether it needs anything.
- With 200 findings the sidebar and the overview table scroll smoothly and only their lists move.
- The sidebar folds to icons, the fold is remembered, and every icon has a tooltip.
- The overview shows counts, the findings table and what the report needs; an empty project offers the library first.
- Everything works by keyboard, in both themes, at 1440, 1024 and 390 wide.
