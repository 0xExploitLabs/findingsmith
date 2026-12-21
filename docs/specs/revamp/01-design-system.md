# Design system: quiet pro tool

Every screen inside a project follows this.
The landing page and the projects page keep the brand's display style and follow [07-landing.md](07-landing.md).

## What is wrong today

- The workspace borrows the landing page's ornament: a pixel cloud across the project overview, italic serif titles in the sidebar and on pages, a floating sidebar card with a shadow. It reads as a brochure, not a tool.
- A finding opens on six stacked property rows before its first word of text. The writing starts below the fold on a laptop.
- Report metadata is split: dates on "Report details", "Prepared by" and classification in the PDF's "Design" panel.
- The sidebar lists findings and hides the rest of the report in a box at the bottom. It does not show the report's shape.
- Spacing is loose and uneven: large gaps between sections, a narrow column with empty space on both sides at 1440.

## Direction

A dense document tool, close to Linear's issue view and a notes app.
The report's text is the largest and darkest thing on the screen.
Controls and labels are smaller and use the muted ink.

- One typeface in the app: Geist. JetBrains Mono for IDs, scores, vectors, code and assets.
- No Instrument Serif, no pixel cloud, no pixel corners and no tilt cards inside a project.
- Colour is for meaning: severity, status, the one primary action on a screen, focus. Everything else is ink on neutral surfaces.
- Borders and surface steps separate areas. Shadows are for things that float: menus, dialogs, toasts.
- Density: 13px UI text, 28 to 32px controls, 8px grid.

## Tokens

Keep the existing colour tokens in the stylesheet (`--brand-*`, `--sev-*`, `--color-*`), both palettes, and the sky blue accent.
Add or settle these, as CSS variables used through Tailwind:

| Token                           | Value                                                                              | Use                                           |
| ------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------- |
| Radius                          | 6px controls, 8px cards and menus, 12px dialogs                                    | Nothing inside a project is rounder than 12px |
| UI text                         | 13px / 20px                                                                        | Lists, labels, buttons, menus                 |
| Small                           | 12px / 16px                                                                        | Meta, counts, hints                           |
| Body                            | 15px / 26px                                                                        | The write-up                                  |
| Page title                      | 24px / 30px, 600                                                                   | A finding's or report's title                 |
| Section heading in the write-up | 17px / 26px, 600                                                                   | `##`                                          |
| Control height                  | 28px compact, 32px default                                                         | Buttons, inputs, selects                      |
| Sidebar width                   | 256px, 48px when folded                                                            |                                               |
| Rail width                      | 304px                                                                              | The right-hand details rail                   |
| Write-up column                 | 720px max                                                                          |                                               |
| Duration                        | 120ms hover and press, 180ms menus and rails, 240ms dialogs                        |                                               |
| Easing                          | `cubic-bezier(0.2, 0, 0, 1)` for entering, ease-in at 2/3 the duration for leaving |                                               |

Text contrast is at least 4.5:1 in both themes, 3:1 for icons and control borders.

## Layout of a project

Three columns, full height, no page-level scroll:

```
+----------+--------------------------------------+-----------+
| Sidebar  | Top bar: where you are, actions      |           |
| 256      +--------------------------------------+  Rail     |
|          | Content, scrolls on its own          |  304      |
|          | write-up column 720 max, centred     |  scrolls  |
+----------+--------------------------------------+-----------+
```

- The sidebar is flush with the window edge, full height, with a right border. It is not a floating card.
- The top bar is 44px: a breadcrumb on the left (project, then the page or finding ID), the save state, then the page's actions on the right.
- The rail holds what describes the document: properties, readiness, notes. It folds away with a button and a shortcut, and its state is remembered.
- Below 1100px wide the rail becomes a sheet opened from the top bar. Below 768px the sidebar is a drawer, as it is today.

## Components

Build screens from `src/ui/primitives.tsx`. Extend it; do not restyle a primitive in place on one screen.

- Button: primary (accent fill, one per screen), secondary (border), ghost (no border). 28 and 32px.
- IconButton with a tooltip that names it and its shortcut.
- Menu, Dialog, Field, TextInput, TextArea, SelectButton, Kbd: restyled to the tokens above.
- New: `Rail` and `RailSection` (a titled, optionally collapsible group), `PropertyRow` (label left, value right, 28px), `Tabs`, `Tooltip`, `EmptyState`, `Badge`.
- Severity: a filled dot plus the word in lists; a soft badge where it is the subject. Never colour alone.
- Status: an icon plus the word.

## Motion

- Hover, press and focus change within 120ms. A press scales nothing larger than a button.
- Menus and popovers grow from their trigger, 180ms. Dialogs fade and rise 8px, 240ms.
- The rail and sidebar slide with a transform, never by animating width on the content.
- Lists do not animate on load. Reordering and removal may, at 180ms.
- Moving between findings is instant: no page transition, no flash of empty content, scroll position reset to the top.
- `prefers-reduced-motion` turns movement into a fade or nothing.

## States every screen handles

Empty, loading, error, long text, many items (200 findings), narrow width, keyboard only, light and dark.

## Keyboard

Keep: Ctrl/Cmd+K search, Ctrl/Cmd+\ fold the sidebar, Ctrl+Alt+L library.
Add: Ctrl/Cmd+. fold the rail, Alt+Up and Alt+Down to the previous and next finding, Ctrl/Cmd+Alt+N new blank finding.
Every shortcut is listed in the search palette beside its command.

## Copy

- Labels are nouns: "Affected assets", "Status". Buttons are verbs: "Add finding", "Download PDF".
- One name per thing everywhere: "finding", "library", "report details", "preview".
- No exclamation marks, no "please", no "simply".
