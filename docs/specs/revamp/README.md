# Findingsmith revamp

The revamp has two goals.
Findingsmith reads and prints like the reports professional penetration testers write.
The app is dense, fast and free of ornament while you write.

These specs are the source of truth for the revamp.
Each task below is one pull request, built by one agent session from its spec.

## Decisions already made

| Question                                                       | Decision                                                                                             | Why                                                                                                                            |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Look of the app interior                                       | "Quiet pro tool": dense, calm, one sans typeface, sky blue only as an accent                         | Chosen by the maintainer. See [01-design-system.md](01-design-system.md).                                                      |
| Landing page                                                   | Keep the brand (sky blue pixel cloud, italic serif headline, butterfly mark), rebuild the page       | Chosen by the maintainer. See [07-landing.md](07-landing.md).                                                                  |
| Host, port, endpoint, method and parameter fields on a finding | Removed. One "Affected assets" list replaces them                                                    | None of 13 published reports and none of 4 reporting tools split the location this way. See [00-research.md](00-research.md).  |
| Finding IDs                                                    | Stable: given when the finding is created, never renumbered by severity                              | Every firm that prints IDs keeps them stable and non-contiguous.                                                               |
| Default finding sections                                       | Description, Impact, Steps to reproduce, Remediation, References                                     | The order most reports share. Summary, Proof of concept, Prerequisites and Retest results stay available as optional sections. |
| CVSS                                                           | Stays, on by default and removable. The severity band is always printed                              | Tools all carry CVSS; reports always print the band, and CVSS beside it when used.                                             |
| Report metadata                                                | One place for all of it, plus a document version and a version history                               | Reports print a "Document properties" block; today the fields are split over two screens.                                      |
| Library                                                        | Stays a copy-on-insert library, gains custom entries, multi-select, save-back and an engagement type | Practitioners name the finding library as the main time saver.                                                                 |

## Out of scope

- DOCX export, scanner import, collaboration, comments and review workflow, translations of the library.
- A server of any kind. Nothing may send report data anywhere.
- An image annotation editor.

## Specs

| File                                           | Covers                                                         |
| ---------------------------------------------- | -------------------------------------------------------------- |
| [00-research.md](00-research.md)               | What real reports and tools do, with sources                   |
| [01-design-system.md](01-design-system.md)     | The look, tokens, layout and motion rules every screen follows |
| [02-report-model.md](02-report-model.md)       | Finding and project data, migration, the PDF's structure       |
| [03-workspace-shell.md](03-workspace-shell.md) | Sidebar, navigation, project overview                          |
| [04-editors.md](04-editors.md)                 | Finding editor and report details editor                       |
| [05-library.md](05-library.md)                 | Library content, custom entries, the picker                    |
| [06-export.md](06-export.md)                   | Preview and export screen, checks, PDF polish                  |
| [07-landing.md](07-landing.md)                 | Landing page and projects page                                 |
| [08-prep-and-finish.md](08-prep-and-finish.md) | Test and stylesheet split, final audit, docs                   |

## Tasks and order

Two tasks run at a time, each in its own worktree.
Tasks in the same wave do not share files beyond small, rebase-safe edits.
A wave starts when the wave before it is merged.

| Wave | Task                                                                             | Spec       | Branch                         |
| ---- | -------------------------------------------------------------------------------- | ---------- | ------------------------------ |
| 1    | T1 Split the browser tests and the stylesheet by area                            | 08, part A | `chore/split-tests-and-styles` |
| 1    | T2 Library content: engagement types and new entries                             | 05, part A | `feat/library-content`         |
| 2    | T3 Report model: affected assets, stable IDs, document properties, PDF structure | 02         | `feat/report-model`            |
| 2    | T4 Design foundation, sidebar and project overview                               | 01, 03     | `feat/workspace-shell`         |
| 3    | T5 Finding editor and report details editor                                      | 04         | `feat/editors`                 |
| 3    | T6 Library: custom entries, picker, save-back                                    | 05, part B | `feat/library-picker`          |
| 4    | T7 Preview and export, checks, PDF polish                                        | 06         | `feat/export`                  |
| 4    | T8 Landing page and projects page                                                | 07         | `feat/landing`                 |
| 5    | T9 Final audit, README and screenshots                                           | 08, part B | `chore/revamp-finish`          |

## Rules for every task

- Read this file, [01-design-system.md](01-design-system.md) and your own spec before writing code.
- Stay inside your spec. If another task's area needs a change to make yours work, make the smallest one and say so in the pull request.
- Stored data must keep working. A project saved or exported before the revamp opens with nothing lost. Every change to a stored shape gets a migration in `normalizeProject` or `normalizeFinding` and a unit test with an old record.
- Tests check behaviour a user can see. Update the browser tests your change affects, and add one for each new behaviour in your spec's "Done when" list.
- Prove UI work in the running app, in light and dark, at 1440, 1024 and 390 wide. Put screenshots in the pull request.
- `pnpm check`, `pnpm typecheck`, `pnpm test` and `pnpm e2e` pass before the pull request opens.
- User-facing text is plain and short. An empty field shows an example value, not an instruction. No em dashes.
- The PDF never names the tool and never carries a watermark.
- Commits follow `type(scope): what changed`.
