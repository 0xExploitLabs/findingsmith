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

## Security

Do not report a vulnerability in a public issue.
[SECURITY.md](SECURITY.md) says how to report one.

## Licence

Unless you say otherwise, any contribution you submit is licensed under both [MIT](LICENSE-MIT) and [Apache-2.0](LICENSE-APACHE), like the rest of the code.
