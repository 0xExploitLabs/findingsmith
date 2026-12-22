# Boxed header

The site goes back to an earlier header: one box around its content. A full-width bar was tried first and rejected, because it did not stand out from the page.
The design to restore is the one box at commit `108596d`, in `src/features/projects/SiteBar.tsx` and the files it uses. It replaces the three separate boxes from `dd467f9`.

## What it looks like

- One rounded box, as wide as the page's content and no wider, 56px high, 8px from the top. The page shows on both sides of it, above it and under it.
- White with a border and a shadow in light mode, dark grey with a border in dark mode. It stands out from the page and from the pixel cloud in both.
- The mark and name on the left, Features, Library, Report and FAQ in a grey group in the middle, the theme switch and one solid button on the right.
- The highlight in the group slides to the link under the pointer and rests on the part being read.
- Below 768px, the box and the menu of `108596d`.

## Two differences from that commit

- The box stays on screen. It no longer fades while the page is read downwards.
- The solid button has today's sky blue in both themes.

## What changes

- The landing page, the projects page and the plain pages (`/compare/`, `/library/`, `/cvss/`, `/faq/`, 404) all use it. The plain pages did not have it at `108596d`: they take the same box, with "Open the app" as the button.
- Styles and code that only the three boxes use are removed.

## What stays

Fixes made since are kept: "Skip to content", focus in the bar not scrolling the page, linked parts stopping clear of the bar, eased scrolling, and the landing page working before its script loads.

## Done when

- At 1440, 1024, 768 and 390px, in light and dark, at the top and scrolled, the box matches a build of `108596d` side by side, except for the two differences.
- Nothing jumps when the script attaches to the landing page.
- `tests/e2e/site-bar.spec.ts` describes this box.
- The maintainer has seen it running and approved it.
