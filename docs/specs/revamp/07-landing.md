# Landing page and projects page (task T8)

Keep the brand, rebuild the page.
The brand is the sky blue pixel cloud, the italic serif headline (Instrument Serif), Geist for everything else, and the butterfly mark.
Runs after T4 to T6 so it can show the real, finished app.

## Scope

`src/features/home/*`, `src/features/projects/*`, `src/ui/PixelField.tsx`, `PixelStamp.tsx`, `motion.tsx`, `scroll.tsx`, `index.html`, `public/sitemap.xml`.

## What is wrong today

- The page is a headline, three small cards and one long scroll animation. A visitor never sees the app itself: no editor, no library, no sidebar.
- The scroll animation zooms through a giant "9.8" for a full screen of scrolling. Mid-way the window shows only huge coloured blocks, and it is unclear what is happening.
- A library smooths the scrolling, so the page lags behind the wheel and the trackpad.
- It does not answer what a pentester asks first: what does the report look like, what is in the library, where does my client's data go, what does it cost.

## Page structure

1. **Header.** The floating pill stays: mark, name, "Features", "Library", "Report", "FAQ" as in-page links, then "Projects", the GitHub link, the theme toggle and one primary button. The button reads "Open projects" when the browser has projects and "New project" when it has none.
2. **Hero.** The pixel cloud, the italic serif headline "Pentest reports, written like notes", one sentence under it, and two buttons: "New project" and "Import project file". Under the buttons a line of three facts in small type: "No account", "Nothing leaves this browser", "Free and open source". Drop the headline swap animation: one headline, set once.
3. **The app, shown.** Directly under the hero, overlapping the cloud's tail: the finding editor as it really looks, in a browser-less frame, large (1100px wide at 1440). It is the first thing seen after the headline, visible without scrolling on a 900px-tall window by at least its top third.
4. **Pick up where you left off.** For a browser with projects: the three most recent, as today, placed before the product tour.
5. **How it works.** Three steps on one row, each with a small real product visual: "Add a finding" (the library), "Write it up" (the editor with a request block and a screenshot), "Download the report" (a PDF page).
6. **Features.** Four sections, alternating sides, each a short heading, two sentences and a product visual:
   - **Write like notes.** Markdown with live preview, the slash menu, tables, pasted screenshots.
   - **A library of 100 findings.** By engagement type: web, API, network, Active Directory, cloud, mobile. Save your own. Use the real count from the library data.
   - **Severity you can defend.** CVSS 3.1 and 4.0, the calculator, and an override that prints its reason.
   - **Checks before you send.** The checks list catching a missing remediation and a leftover TODO.
7. **The report.** "Structured the way consultancies write them." The existing typeset pages, now showing the real page order: cover, document properties, contents, executive summary, findings summary, a finding. A fan or a horizontal run of pages the visitor can scrub by scrolling, where every scroll position is a readable frame. A short list beside it names the parts. No zoom through a numeral.
8. **Privacy.** One section with the headline "Your client's data never leaves this browser." Three facts: stored in IndexedDB, no account and no server, one file to back up or move a project. A sentence saying the app makes no network request with report content, and a link to the source.
9. **Comparison.** The table from the README: this tool beside self-hosted report platforms, honest about what a server-based tool does better (several people editing at once).
10. **FAQ.** Real answers, as a list of disclosures:
    - Is it free? Yes, and open source under MIT or Apache-2.0.
    - Where is my data? In this browser. Export a project file to back it up.
    - Does the PDF mention the tool? No. No name and no watermark.
    - Can I use my own logo and colour? Yes.
    - Which CVSS versions? 3.1 and 4.0, or a bare score, or no CVSS at all.
    - Can I export to Word? Not yet. PDF only.
    - Can a team work on one report? Not at the same time. Share the project file.
    - Does it work offline? Yes, once loaded.
11. **Closing.** The headline again, smaller, with "New project".
12. **Footer.** As today, with the butterfly.

## Product visuals

- Render them from the real components with sample data, not from image files, so they are sharp, follow the theme and cannot go out of date. They must not read or write IndexedDB and must not take keyboard focus: mark them `inert` and hide them from assistive technology, with a text alternative on the frame.
- Where a real component cannot be mounted without its store, build a static frame from the same primitives and tokens.
- The sample data lives in `src/features/home/sample.ts`: one project, "External web application test" for "Northwind Traders", with seven findings across the severities.
- Load the visuals below the first screen lazily. The landing page must not pull the Markdown editor or the PDF renderer into its first load.

## Motion

- Native scrolling. Remove the smooth-scroll library from these pages; delete the dependency if nothing else uses it.
- Scroll-linked effects use transforms and opacity only and stay at 60 frames per second on a mid-range laptop. No effect pins the page for more than one window height.
- At every scroll position the window shows a composed, readable frame.
- Sections rise in once, 12px and a fade, 400ms, staggered 60ms within a row. Nothing replays on scrolling back.
- The pixel cloud stays different on every load and never covers the words, as its tests require. It pauses when off screen.
- With reduced motion the page is at rest: nothing pinned, hidden or moving.

## Performance and search

- Largest contentful paint under 2 seconds on a throttled "Fast 4G" profile, layout shift 0 after the fonts load.
- The title, description, link preview picture, sitemap and robots file keep working; update the description and the picture to match the new page.
- One `h1`, headings in order, landmarks, visible focus, 4.5:1 text contrast on the cloud and the blue field.

## Projects page

- Same brand with less ornament: the title, then the list.
- A project card shows its name, client, the severity mix, the count of findings and when it was edited. Its menu: open, rename, duplicate, export file, delete.
- Sorting by last edited, name or client, and a search field once there are more than eight projects.
- The stacked pages behind a card and their pointer tilt stay only if they hold 60 frames per second; otherwise replace them with a still stack.
- Dropping a project file anywhere on the page imports it, as today, with a visible drop target while dragging.
- The new-project dialog asks for the name and, optionally, the client.
- Empty state: a short line and "New project", plus "Import project file".

## Done when

- A visitor sees the real finding editor before the second screen, and the library, the checks and the report's pages further down.
- No scroll position shows an unreadable or empty frame, and the page moves with the wheel or trackpad without delay.
- The FAQ answers the eight questions above.
- The first load does not include the Markdown editor or the PDF renderer.
- The existing browser tests for search engines, the footer, reduced motion and the cloud pass, updated where the page's structure changed, with new ones for the product visual, the FAQ and the header's in-page links.
- Works at 1440, 1024 and 390 wide, in both themes.
