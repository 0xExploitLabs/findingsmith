# Preparation and finish

## Part A: split the browser tests and the stylesheet (task T1)

Every later task edits the browser tests and the stylesheet. Today each is one file, so two tasks running side by side would collide on every change.
This task moves code and changes no behaviour.

### Browser tests

- Split `tests/e2e/report.spec.ts` (about 1250 lines, 37 tests) into files by area: `home.spec.ts`, `projects.spec.ts`, `workspace.spec.ts`, `finding.spec.ts`, `editor.spec.ts`, `library.spec.ts`, `search.spec.ts`, `pdf.spec.ts`, `theme.spec.ts`.
- Shared helpers (creating a project, adding a finding, reading the downloaded PDF) move to `tests/e2e/helpers.ts`.
- Every test keeps its title and body. The number of tests before and after is the same; state both numbers in the pull request.

### Stylesheet

- Split `src/app.css` (about 1700 lines) into files under `src/styles/`: `tokens.css`, `base.css`, `controls.css`, `site.css` (landing and projects pages), `workspace.css`, `editor.css`, `library.css`, `report.css`. `src/app.css` keeps the imports, in an order that keeps the cascade as it is.
- No rule is added, removed or changed. Prove it: build before and after and show that the built stylesheet holds the same rules in the same order.

### Done when

- `pnpm check`, `pnpm typecheck`, `pnpm test` and `pnpm e2e` pass with the same test count.
- The built CSS is unchanged apart from its file name.

## Part B: final audit, README and screenshots (task T9)

Runs last, alone, once T1 to T8 are merged.

### Audit

Walk the whole app as a tester would, in both themes, at 1440, 1024 and 390 wide: land on the page, create a project, add three findings from the library and one blank, write one up with a screenshot and a request block, fill in the report details, read the checks, download the PDF, save a finding to the library, export and import the project.

Fix what the walk turns up:

- Anything that looks different between screens without a reason: spacing, radius, type size, button order, icon size, the way a menu or tooltip opens.
- Anything left of the old look inside a project.
- Keyboard traps, missing focus rings, controls without a name, contrast under 4.5:1.
- Motion that janks, replays or ignores reduced motion.
- Copy that names one thing two ways.

### Clean-up

- Remove components, styles, dependencies and stored-shape fields nothing uses any more.
- Keep the first load of the workspace free of the PDF renderer until the preview screen opens, and of the library's data until the library opens. Report the bundle sizes before and after.

### Documentation

- README: rewrite "What you get" and "How a report is put together" for what the app now does: affected assets, stable IDs, the document properties page, the library's size and engagement types, custom entries, the checks. Update the comparison only where it changed.
- Replace `docs/workspace.png` and both banners with shots of the new app, taken from the running build.
- Update `public/sitemap.xml` and the link preview picture if T8 left them behind.

### Done when

- The walk above completes with no visual or behavioural inconsistency left, and the pull request shows the before and after of each fix.
- The README describes the app as it is, with current screenshots.
- No unused dependency, component or style remains.
