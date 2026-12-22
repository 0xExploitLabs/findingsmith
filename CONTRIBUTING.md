# Contributing

Contributions are welcome, from a typo fix to a new feature.

## Where to start

- **The finding library.**
  Add a finding you write up often, or improve the wording of an existing one.
  Entries live in `src/data/library.ts`, and each one needs a kind of test, a category and a CVSS 3.1 vector.
- **The PDF.**
  Layout and typography improvements to the report in `src/pdf`.
- **Bugs and rough edges.**
  If something looks off or behaves oddly, open an issue with what you did and what you saw, or send the fix.

## Sending a change

1. Fork the repository and create a branch from `main`.
2. Make your change, and add or update a test when it changes behaviour.
3. Run the checks below until they pass.
4. Open a pull request that says what the problem was and how you checked the fix.

For anything large, open an issue first so we can agree on the direction before you spend the time.

## Checks

You need Node.js 22 or later and pnpm. Run `pnpm install` once, then:

```sh
pnpm check       # lint and format (pnpm fix applies the fixes)
pnpm typecheck   # TypeScript
pnpm test        # unit tests
pnpm e2e         # browser tests against the production build
```

The browser tests use Playwright's Chromium.
To use one you already have, set `CHROMIUM_PATH`, for example `CHROMIUM_PATH=/usr/bin/chromium pnpm e2e`.

## Conventions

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

Do not report a vulnerability in a public issue.
[SECURITY.md](SECURITY.md) says how to report one.

## Licence

Unless you say otherwise, any contribution you submit is licensed under both [MIT](LICENSE-MIT) and [Apache-2.0](LICENSE-APACHE), like the rest of the code.
