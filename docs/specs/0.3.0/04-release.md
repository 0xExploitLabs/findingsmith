# Package and release

## npm package

- The root `package.json` becomes the published package `@0xexploitlabs/findingsmith`. release-please already sets its version, so the app, the package and the tag share one.
- The product, the command and the MCP server are called `findingsmith`. Only the package has the longer name, because npm lets only the organisation publish under it.
- The package holds the built app, the bundled server, the README and the licenses. A `files` list names them.
- It has no runtime dependencies and no install scripts. Everything it uses is bundled, so every package is a development dependency.
- `pnpm pack` builds the app and the server first, so a package never holds an old build.
- The build writes the licenses of the packages it bundles into `licenses.md`, one for the app and one for the server. The licenses of the fonts are in `LICENSES/`.
- It weighs 3.4 MB to download and 10.3 MB on disk. It has no source maps, tests or screenshots, and none of the files that only search engines read.
- `.github/workflows/package.yml` packs it once. On Linux, macOS and Windows it installs that file in an empty folder, and an MCP client starts it with `npx`, calls `create_project` and writes a finding.

## Publishing

- The release workflow publishes after release-please has created the release. It uses npm trusted publishing, so no npm token is stored.
- The package is built from the release's own commit, also when something else was merged since.
- It publishes the file that was tried on the three systems. Only the last job has `id-token: write`, and that job runs nothing but npm.
- That job runs in the GitHub environment `npm`, which allows only the branch `main`. npm accepts no other, so a branch with a changed workflow cannot publish.
- Only actions owned by GitHub or verified are allowed in the organisation. These are `actions/*` and `googleapis/release-please-action`.
- A failed publish can be run again without a new release.

### Staged publishing

npm can hold a version back until a maintainer approves it with a second factor.
0.3.0 does not use it.
The maintainer who merges the release pull request would also approve the package, and a forgotten approval leaves the website ahead of the program.
It is worth it once a second person can merge to `main`. The change is `npm stage publish` in `release.yml`, and a trusted publisher without `npm publish`.

## Release day

npm sets a trusted publisher on a package that exists, and drops one that has not published within 2 days ([npm's documentation](https://docs.npmjs.com/trusted-publishers)).
So the first version is a release candidate published by hand, and 0.3.0 itself is the first version that the trusted publisher publishes.
Do steps 2 to 4 on the same day.

### 1. Publish a release candidate by hand

Do this when everything for 0.3.0 except the agent setup page is on `main`. That page must not go live before the package exists.
Your npm account needs two-factor authentication and the right to publish for `0xexploitlabs`.

```sh
git clone https://github.com/0xExploitLabs/findingsmith.git findingsmith-rc
cd findingsmith-rc
pnpm install --frozen-lockfile
npm version 0.3.0-rc.0 --no-git-tag-version
pnpm pack --out findingsmith.tgz
pnpm try:package findingsmith.tgz
npm publish ./findingsmith.tgz --tag next
```

Then check it:

- `npm view @0xexploitlabs/findingsmith dist-tags` shows `next` and `latest` at 0.3.0-rc.0. npm needs a `latest`, and this is the only version.
- `npx -y @0xexploitlabs/findingsmith` opens the app from an empty folder.
- The README on the package's page shows its images, with the system in light and in dark mode.
- Afterwards run `npx -y @0xexploitlabs/findingsmith stop`. 0.3.0 does not replace a running 0.3.0-rc.0, because it compares only the three numbers.

### 2. Add the trusted publisher

On npmjs.com open the package, then **Settings**, **Trusted Publisher**, **GitHub Actions**. npm does not check the values, and capitals count.
The environment is the one named `npm` in the GitHub repository, under **Settings**, **Environments**. It allows only the branch `main`, so a workflow on another branch cannot publish. Check that it is there and has that rule before you go on.

| Field                | Value                                         |
| -------------------- | --------------------------------------------- |
| Organization or user | `0xExploitLabs`                               |
| Repository           | `findingsmith`                                |
| Workflow filename    | `release.yml`                                 |
| Environment name     | `npm`                                         |
| Allowed actions      | Allow `npm publish`. Leave `npm dist-tag` off |

The same from a terminal, with npm 11.15 or later:

```sh
npm trust github @0xexploitlabs/findingsmith --file release.yml --repo 0xExploitLabs/findingsmith --env npm --allow-publish
```

### 3. Merge the release pull request

The workflow makes the tag and the GitHub release, tries the package on the three systems and publishes it as `latest`.
This first publish confirms the trusted publisher, and the limit of 2 days is gone.

When only the publish fails, the release stays as it is:

- **A wrong value or an expired trusted publisher.** Delete it on npmjs.com and add it again. Then open the run and choose **Re-run failed jobs**, not **Re-run all jobs**: in a full second run release-please finds nothing to release, and the publish is skipped. GitHub allows this for 30 days.
- **A mistake in the workflow itself.** A second run uses the same workflow file. Publish the file that was tried by hand:

  ```sh
  gh run download <run> -R 0xExploitLabs/findingsmith -n npm-package
  npm publish ./findingsmith.tgz
  ```

  The trusted publisher then still has to publish within its 2 days, or be added again before the next release.

### 4. Close the other ways in

- Under **Settings**, **Publishing access**, choose **Require two-factor authentication and disallow tokens**. The trusted publisher goes on working.
- `npm dist-tag rm @0xexploitlabs/findingsmith next` takes the release candidate out of the way.

## The command an agent starts

The website is updated at any time, so an agent has to start the newest published version.
This was tried with npm 10.5, 10.9 and 11.21 against a registry on the same computer, with 0.9.1 in npx's cache and 0.9.2 published after it.

| Case                                             | `npx -y <package> mcp` | `npx -y <package>@latest mcp` |
| ------------------------------------------------ | ---------------------- | ----------------------------- |
| 0.9.1 in npx's cache                             | 0.9.2                  | 0.9.2                         |
| 0.9.1 installed in the current folder            | **0.9.1**              | 0.9.2                         |
| 0.9.1 installed globally                         | **0.9.1**              | 0.9.2                         |
| No network, 0.9.1 in npx's cache                 | 0.9.1 after 71 seconds | 0.9.1 after 71 seconds        |
| No network, with `--fetch-retries=0`             | Not tried              | 0.9.1 after 1 second          |
| 0.9.2 came out less than 5 minutes after a start | Fails with `ETARGET`   | Fails with `ETARGET`          |

- npm waits 10 and then 60 seconds before it tries the network again, and only then uses its cache. Claude Code gives a server 30 seconds to start, so without a network it would not start at all.
- `ETARGET` ends by itself. npm keeps the list of versions for 5 minutes, and the next start after that works.
- `--prefer-offline` is no way out: with a network it starts the old version.

The setup page and the README use this command:

```sh
npx --fetch-retries=0 -y @0xexploitlabs/findingsmith@latest mcp
```

## Version

`feat` commits make release-please propose 0.3.0. No commit carries a breaking-change mark, because nothing breaks.

1.0.0 follows when testers have used MCP and the project file format is promised to stay readable. It is requested with the `Release-As: 1.0.0` footer described in the release steps.

## Checks before the release is merged

- A project file exported from 0.2.0 imports, and a browser holding 0.2.0 data opens it unchanged.
- The full unit and browser suites pass on `main`.
- The packed package works on Linux, macOS and Windows in CI.
- V1's findings are fixed or listed for the maintainer.

## After the release

The setup command is tried from the public registry in a clean folder.
