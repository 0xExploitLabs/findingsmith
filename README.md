<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/banner-dark.png">
    <img src="docs/banner-light.png" alt="Findingsmith: pentest reports, written like notes" width="100%">
  </picture>
</p>

# Findingsmith, by 0xExploitLabs

Findingsmith is a pentest report generator that runs entirely in your browser.
You write each finding like a note, give it a CVSS vector and your evidence, and download a typeset PDF your client can read.
There is no account and no server: your projects live in your browser and never leave your device.

Made by [0xExploitLabs](https://0xexploitlabs.org).
Use it at [findingsmith.0xexploitlabs.org](https://findingsmith.0xexploitlabs.org).

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/workspace-dark.png">
    <img src="docs/workspace.png" alt="A finding open in Findingsmith: the write-up under its title, and its severity, status and affected assets in the rail beside it" width="100%">
  </picture>
</p>

## Why

Most of a pentest report is formatting.
The findings are already in your notes, and the hours go into moving them to a Word template, fixing the numbering and arguing with tables.

Findingsmith lets you write the report the way you take notes and lays it out for you.
Because nothing is uploaded, you can use it on an engagement without asking anyone where client data ends up.

## What you get

- **An editor that feels like a notes app.**
  A finding is a Markdown write-up with live preview: the markup hides itself and the text looks like the report.
  The writing starts under the title, and severity, status and the rest sit in a rail beside it.
  Type `/` for headings, tables, checklists, images and code blocks in any language.
  A table is a grid you fill in cell by cell, and an empty section tells you what belongs in it.
  Text pasted from a web page or a chat answer keeps its inline code, bold, links, lists, tables and code blocks.
- **Evidence where it belongs.**
  Paste or drop screenshots straight into a finding.
  `/request` adds a highlighted HTTP request and response pair.
- **Affected assets as one list.**
  Each finding lists the URLs, hosts or `host:port` pairs it affects, one per line.
  Paste several lines and each becomes an asset.
- **IDs that stay.**
  A finding gets its ID, such as `F-003`, when you create it and keeps it when the severity changes or another finding is deleted.
  The prefix is yours to set, and you can renumber the report on purpose before the first delivery.
- **A library of 102 findings.**
  The entries cover web, API, network, Active Directory, cloud and mobile tests.
  Each comes with a description, impact, remediation, references, a CWE and a CVSS vector.
  Search by name, CWE or tag, filter by kind of test, severity or category, tick several and add them in one action.
- **Your own entries.**
  Save a finding you wrote to the library and it is offered in every project, without its assets, steps or screenshots.
  Edit, duplicate and delete your entries, and export them to a file to move them to another browser.
- **Severity you can defend.**
  Paste a CVSS 3.1 or 4.0 vector, build one in the calculator, or type a bare score.
  The severity follows the score, so a 5.3 is always Medium.
  Rate a finding differently and the report prints both ratings and your reason.
  A finding that should not be scored can drop CVSS and keep its severity.
- **A report, not a printout.**
  The PDF has a cover, a document properties page, linked contents, an executive summary with a risk overview, a findings summary, one section per finding and a severity appendix.
  You choose its colour and logo.
  No tool name or watermark appears anywhere in the file.
- **A preview that keeps its place.**
  The preview shows the PDF page by page with zoom, and stays on the page you were reading while the report changes.
- **Checks before you send.**
  The checks list what the report still lacks: a client or date that is not set, a missing executive summary, a finding without remediation or affected assets, example text or a `TODO` left in a section, a screenshot that did not load.
  Each one links to the field or line that fixes it, and none of them blocks the download.
- **Retests.**
  Set a finding to Fixed, Partially fixed, Risk accepted or Not retested, and the report prints each finding's status.
  A first report leaves the status out.
- **Your data stays yours.**
  Everything is stored in your browser's IndexedDB.
  Export a project to one file to back it up or move it to another browser.
  Private notes on a finding are never printed.
- **Fast to move around.**
  Ctrl+K (Cmd+K on macOS) jumps to any finding, section or command, and lists every shortcut beside its command.
  Alt+Up and Alt+Down move between findings, Ctrl+\ folds the sidebar and Ctrl+. folds the details rail.
  Light and dark themes, and a layout that works on a phone.

## How it compares

PwnDoc, SysReptor, Ghostwriter and WriteHat are good tools built for a team that runs a server.
Findingsmith is for a tester who wants to open a tab and write.

|                         | Findingsmith                      | Self-hosted report platforms                |
| ----------------------- | --------------------------------- | ------------------------------------------- |
| Setup                   | Open the site, or any static host | A server, a database and accounts           |
| Where client data lives | Your browser only                 | The server you run or rent                  |
| Works offline           | Yes                               | Only on the network that reaches the server |
| Writing                 | Markdown with live preview        | Web forms or Markdown fields                |
| Output                  | Typeset PDF                       | DOCX or PDF from templates                  |
| Finding library         | 102 entries, plus your own        | A shared library on the server              |
| Team collaboration      | Export and share a project file   | Built in                                    |

If several people edit one report at the same time, a server-based tool fits better.
If you work alone or cannot let client data leave your machine, Findingsmith is quicker to start with.

## How a report is put together

A project has two kinds of document.

**Report details** hold what comes before the findings.
The rail keeps the report's metadata in one place: client, testing period, approach, report date, document version, classification, ID prefix, who prepared and reviewed the report, and a version history.
The text holds sections such as the executive summary, scope and methodology.
Each `## Heading` becomes a numbered section of the report.
A section with "summary" in its title opens the report next to the risk overview.
Sections titled "Conclusion" or "Strategic recommendations" print after the findings.

**Findings** work the same way.
Their `##` sections, usually Description, Impact, Steps to reproduce, Remediation and References, are printed in the order you write them.
Summary, Prerequisites, Proof of concept and Retest results can be added to any finding.
Sections left empty are skipped.
Each finding prints its ID, severity, CVSS score and vector, affected assets, CWE and CVE above its write-up.

The PDF prints its pages in this order:

1. The cover, with the client, the dates and how many findings of each severity there are.
2. Document properties: the metadata that is set, the version history, and the confidentiality statement and disclaimer when the report has them.
3. Contents, with every section and finding linked to its page.
4. The executive summary and the other sections, in the order written.
5. The findings summary: every finding by ID, severity and score.
6. The detailed findings, most severe first, each under the ID it was given.
7. The closing sections and the severity appendix.

## Severity scale

| CVSS base score | Severity |
| --------------- | -------- |
| 9.0 to 10.0     | Critical |
| 7.0 to 8.9      | High     |
| 4.0 to 6.9      | Medium   |
| 0.1 to 3.9      | Low      |
| 0.0             | Info     |

CVSS 3.1 scores follow the base score formula of the specification.
CVSS 4.0 scores use the macrovector lookup published by FIRST.
A malformed vector is rejected instead of scored.

## Run it

You need Node.js 22 or later and pnpm.

```sh
git clone https://github.com/0xExploitLabs/findingsmith.git
cd findingsmith
pnpm install
pnpm dev
```

Open the address Vite prints.

To host it yourself, run `pnpm build` and serve the `dist/` folder from any static host.
There is no backend to set up.
The repository includes a `wrangler.jsonc` for Cloudflare, which serves `dist/` as static files.

## Contributing

Contributions are welcome, from a typo fix to a new feature.

Good places to start:

- **The finding library.**
  Add a finding you write up often, or improve the wording of an existing one.
  Entries live in `src/data/library.ts`, and each one needs a kind of test, a category and a CVSS 3.1 vector.
- **The PDF.**
  Layout and typography improvements to the report in `src/pdf`.
- **Bugs and rough edges.**
  If something looks off or behaves oddly, open an issue with what you did and what you saw, or send the fix.

How to send a change:

1. Fork the repository and create a branch from `main`.
2. Make your change, and add or update a test when it changes behaviour.
3. Run the checks below until they pass.
4. Open a pull request that says what the problem was and how you checked the fix.

For anything large, open an issue first so we can agree on the direction before you spend the time.

```sh
pnpm check       # lint and format (pnpm fix applies the fixes)
pnpm typecheck   # TypeScript
pnpm test        # unit tests
pnpm e2e         # browser tests against the production build
```

The browser tests use Playwright's Chromium.
To use one you already have, set `CHROMIUM_PATH`, for example `CHROMIUM_PATH=/usr/bin/chromium pnpm e2e`.

A few conventions keep the code consistent:

- Commit messages follow `type(scope): what changed`, such as `fix(pdf): keep a table row on one page`.
- User-facing text is plain and short, and empty fields show an example instead of an instruction.
- Nothing may send report data anywhere: no analytics, no remote fonts, no network calls with project content.

## Releasing

A maintainer cuts a release by merging the release pull request.
[release-please](https://github.com/googleapis/release-please) opens that pull request after a push to `main` and rebuilds it on every later push.
The pull request is titled `chore(main): release X.Y.Z`, sets the version in `package.json` and writes `CHANGELOG.md` from the commit messages.

To release:

1. Open the release pull request and press **Approve workflows to run**.
   GitHub Actions opened the pull request, so its checks wait for a maintainer to start them.
   If the button is missing, close the pull request and reopen it, which starts the checks.
2. When both checks pass, approve the pull request and merge it.
   Its author is the bot, so you can approve it yourself.
3. The merge starts the release workflow, which tags the merged commit `vX.Y.Z` and publishes the GitHub release.

The commits since the last release decide the next version:

| Commit                                                             | Next version before 1.0.0 |
| ------------------------------------------------------------------ | ------------------------- |
| `fix` or `perf`                                                    | Patch, 0.2.0 to 0.2.1     |
| `feat`                                                             | Minor, 0.2.0 to 0.3.0     |
| Breaking change, marked `feat!` or with a `BREAKING CHANGE` footer | Minor, 0.2.0 to 0.3.0     |

The changelog lists `feat`, `fix` and `perf` commits.
Commits of other types, such as `test`, `chore` and `docs`, are left out and do not start a release on their own.

Version 1.0.0 is released only on request.
To request it, end the message of a commit that lands on `main` with this footer:

```
Release-As: 1.0.0
```

From 1.0.0 on, a breaking change raises the major version.

`CHANGELOG.md` is generated.
Never edit it by hand.

The release workflow needs the repository setting **Allow GitHub Actions to create and approve pull requests**, found under **Settings**, **Actions**, **General**, **Workflow permissions**.

## Security

Please do not report vulnerabilities in public issues.
See [SECURITY.md](SECURITY.md) for how to report one.

## License

The code is licensed under either of [MIT](LICENSE-MIT) or [Apache-2.0](LICENSE-APACHE), at your option.
Unless you say otherwise, any contribution you submit is licensed the same way.

Fonts bundled in `public/fonts` keep their own licenses:

- JetBrains Mono, SIL Open Font License 1.1, see `LICENSES/OFL-1.1-JetBrainsMono.txt`.
- Noto Sans, a Latin, Greek and Cyrillic subset used as the PDF fallback, SIL Open Font License 1.1, see `LICENSES/OFL-1.1-NotoSans.txt`.
- Geist and Instrument Serif, the interface typefaces, SIL Open Font License 1.1, installed from the `@fontsource` packages.
- 0x Sans, used in the PDF only, is the 0xExploitLabs brand typeface and is not covered by the code license.
