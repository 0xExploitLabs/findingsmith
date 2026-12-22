# Findingsmith 0.3.0

0.3.0 lets an AI agent write a report into Findingsmith while the tester watches.
It also restores an earlier header and shortens the README.

## Decisions

| Question                          | Decision                                                                                                                            |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Where the agent's connection runs | On the tester's computer. 0xExploitLabs hosts nothing and nothing costs money.                                                      |
| How it is installed               | One npm package, `@0xexploitlabs/findingsmith`. `npx --fetch-retries=0 -y @0xexploitlabs/findingsmith@latest mcp` is the MCP setup. |
| Where local projects are stored   | Files on disk. The agent and the browser tab both read and write them through one local server.                                     |
| Agent against tester              | Every write reaches the disk before it is confirmed. An agent cannot replace a finding that changed since the agent read it.        |
| Deleting                          | Agents get no delete tool in 0.3.0.                                                                                                 |
| The website                       | It stays as it is. A report made locally moves there with the project file the app already exports and imports.                     |
| Compatibility                     | No breaking change. The project file stays at format version 2, and data stored by 0.2.0 opens unchanged.                           |

## Specs

| File                                   | Covers                                                   |
| -------------------------------------- | -------------------------------------------------------- |
| [01-mcp.md](01-mcp.md)                 | The local server, the MCP tools and their safety rules   |
| [02-header.md](02-header.md)           | The boxed header                                         |
| [03-readme.md](03-readme.md)           | The new README and the wording that MCP makes false      |
| [04-release.md](04-release.md)         | The npm package, the release and its checks              |
| [05-agent-setup.md](05-agent-setup.md) | The setup page for AI agents and the pill that copies it |

## Tasks

Two run at a time. A task starts when those it needs are done.

| Task                                                      | Branch              | Needs                         |
| --------------------------------------------------------- | ------------------- | ----------------------------- |
| H1: boxed header                                          | `feat/boxed-header` |                               |
| M1: one live finding from an agent                        | `feat/mcp-local`    |                               |
| L1: watching the agent write                              | `feat/mcp-local`    | M1                            |
| M2: the remaining tools                                   | `feat/mcp-tools`    | L1 approved by the maintainer |
| R1: README and wording                                    | `docs/readme-0.3.0` | H1, M2                        |
| P1: npm package and release job                           | `build/npm-package` | M2                            |
| A1: agent setup page and pill                             | `feat/agent-setup`  | P1, before it goes live       |
| V1: bug hunt over M1 and M2, by someone who wrote neither |                     | M2                            |

The maintainer sees H1 and L1 running before either is pushed.

## Out of scope

- M2, the remaining tools. They follow in the next release, with the website connection.
- "Connect agent" on findingsmith.0xexploitlabs.org. It needs a check of how Chrome, Firefox and Safari treat a website that calls a local address, and its own spec.
- Scanner import, a CVSS 4.0 calculator and Word export.
- Any server run by 0xExploitLabs.
