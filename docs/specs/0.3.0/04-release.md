# Package and release

## npm package

- The root `package.json` becomes the published package `findingsmith`. release-please already sets its version, so the app, the package and the tag share one.
- The package holds the built app, the bundled server, the README and the licenses. A `files` list names them.
- It has no runtime dependencies and no install scripts. Packages used only for building become development dependencies.
- The licenses of the bundled packages and fonts are included.
- CI packs it, installs the tarball in an empty folder and calls `create_project` through MCP.

## Publishing

- The release workflow publishes after release-please has created the release, using npm trusted publishing, so no npm token is stored.
- Only actions owned by GitHub or verified are allowed in the organisation.
- A failed publish can be run again without a new release.

The maintainer does two things once: creates the npm account, and publishes or sets up the package the first time if npm requires it before trusted publishing. P1 checks npm's current documentation and writes the exact steps.

## Version

`feat` commits make release-please propose 0.3.0. No commit carries a breaking-change mark, because nothing breaks.

1.0.0 follows when testers have used MCP and the project file format is promised to stay readable. It is requested with the `Release-As: 1.0.0` footer described in the release steps.

## Checks before the release is merged

- A project file exported from 0.2.0 imports, and a browser holding 0.2.0 data opens it unchanged.
- The full unit and browser suites pass on `main`.
- The packed package works on Linux, macOS and Windows in CI.
- V1's findings are fixed or listed for the maintainer.

## After the release

`npx -y findingsmith mcp` is tried from the public registry in a clean folder.
