# Local server and MCP tools

A tester adds one MCP server to their agent.
The agent creates a report and adds findings, which appear in an open Findingsmith tab as they are written.
The tester edits them and downloads the PDF from that tab.

## Commands

| Command             | What it does                                                                               |
| ------------------- | ------------------------------------------------------------------------------------------ |
| `findingsmith`      | Starts the local server if it is not running and opens the app in the browser              |
| `findingsmith mcp`  | Speaks MCP over stdio, for an agent to start. Starts the local server if it is not running |
| `findingsmith stop` | Stops the local server                                                                     |

`findingsmith mcp` writes only MCP messages to stdout. Everything else goes to stderr.

## Processes

The local server is a process of its own, separate from `findingsmith mcp`.
An agent stops its MCP process when its session ends, and the tester must still be able to edit and download the report.
Several agents can run at once, and they all use the same local server.

- It listens on `127.0.0.1` only, on port 4100, or on a free port when 4100 is taken.
- It writes its port, process ID, version and secret to `server.json` in the data folder, readable by the owner only.
- Two processes that start it at the same moment end up with one server.
- It exits after 30 minutes with no open tab and no connected MCP process.
- A newer `findingsmith` replaces an older running server. The open tab reconnects by itself.
- A stale `server.json`, left by a crash, is detected and replaced. A process ID alone is not proof: the server must answer with its secret.

## Storage

The data folder is `$FINDINGSMITH_HOME`, or `~/.findingsmith`.
Folders have mode 0700 and files 0600.

The disk holds the only copy. The tab keeps nothing in IndexedDB in local mode, so there are no two copies to merge.

- Records have the shapes in `src/domain/types.ts` and are read through `normalizeProject` and `normalizeFinding`.
- A write goes to a temporary file, is synced, then renamed over the old one. A crash leaves the old file or the new one, never half of one.
- Writes to one project run one after another.
- An ID in a path is checked to be a UUID before it is used.
- A file that cannot be read is reported and left alone, never overwritten.

## The app in local mode

It is the same build as the website. The local server marks the page it serves, and the app picks its storage from that mark.

- `src/data/db.ts` is split into one interface with two implementations: IndexedDB, unchanged for the website, and the local server.
- The local server tells every open tab which project was written. This feeds the existing `onWrittenElsewhere`, so `useWorkspace` treats an agent like another tab.
- The app opens on the project list. The landing page is not shown.
- When the server cannot be reached, the app says so, keeps the unsaved edit and saves it once the server is back.
- The tester's unsaved edit wins over an agent's write to the same finding.

## Safety

The threat is another website, or another program on the network, reaching client findings through the local port.

- Every API request needs the secret in an `Authorization` header, but two: exchanging the one-time code for it, and a challenge by which the server proves that it knows it. No cookie is used, because cookies are shared between ports.
- The browser gets the secret by exchanging a one-time code from the address it was opened with. The code is in the part after `#`, works once and expires after 60 seconds.
- The tab keeps the secret in `localStorage`, which is separate for each port.
- A request whose `Host` is not `127.0.0.1` or `localhost` with the right port is refused. This stops DNS rebinding.
- A request with a foreign `Origin` is refused, and no CORS header is ever sent.
- The served page has a content security policy that lets it load from and connect to its own origin only. An image address in text written by an agent therefore cannot send anything out.
- Request bodies have a size limit.
- The server makes no outgoing request.

Text from an agent is untrusted. A page under test can steer the agent that reads it.

## Tools

Names, descriptions and errors are written for a model: say what the tool does, when to use it, and what to do about an error.
Input is validated, and an invalid CVSS vector is refused with the parser's message.

| Tool             | Task | Does                                                                                                                                       |
| ---------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `create_project` | M1   | Creates a report from a name, with client, dates and scope if known. Opens the tab when none is open. Returns the project's ID and address |
| `add_finding`    | M1   | Adds a finding: title, CVSS vector or severity, affected assets, CWE, CVE. Returns its ID, such as `F-003`, its severity and its revision  |
| `write_section`  | L1   | Writes one section of a finding, which the tab shows being typed                                                                           |
| `list_projects`  | M2   | Lists reports with their client and number of findings                                                                                     |
| `get_project`    | M2   | Returns a report's details, its text and its findings in brief                                                                             |
| `update_project` | M2   | Changes details or one section of the report's text                                                                                        |
| `search_library` | M2   | Searches the built-in write-ups and the tester's own. `add_finding` takes the ID of one to start from                                      |
| `get_finding`    | M2   | Returns one finding with its revision                                                                                                      |
| `update_finding` | M2   | Changes the fields given. Needs the revision the agent last read                                                                           |
| `add_image`      | M2   | Attaches a PNG or JPEG, from a file path or base64, to a finding                                                                           |
| `check_report`   | M2   | Lists what the report still lacks, from `reportChecks`                                                                                     |
| `export_project` | M2   | Writes the project file to a path, for the website or another computer. Refuses to replace a file                                          |

- Severity comes from `rate`, IDs from `nextNumber`, sections from the existing section code. The rules are not written a second time.
- `update_finding` with an old revision changes nothing. It returns the current finding and says that the tester or another agent changed it.
- `get_finding` leaves out the private notes and says when there are some. An agent cannot write them.
- Results are short. A list never returns whole write-ups.

## Watching the agent

A tester has to see the agent at work: what it is doing, and the text as it is written.
M1 stored a whole finding in one call, so the tab showed nothing for 12 seconds and then one new row.

An MCP server receives a call only when the agent has finished writing it. Word by word progress from the model does not exist, so the work is split into small calls and the tab shows each one being written.

### Small calls

- `add_finding` takes the title and the facts: CVSS vector or severity, assets, CWE, CVE. It no longer takes the write-up. The finding is in the tab as soon as the agent knows what it found.
- `write_section` writes one section of a finding, such as Description or Impact. One call for each section.
- `write_section` replaces nothing that somebody else wrote. A section that already has text needs the finding's revision, as `update_finding` does.
- The instructions tell the agent to add a finding first and then write its sections one at a time, in order.
- The input schema of `add_finding` says that it needs a CVSS vector or a severity, so an agent does not learn it from an error.

### The tab follows

- The tab opens the finding the agent works on and scrolls to the section being written.
- Following stops when the tester clicks, types, scrolls or opens something else. One button takes it up again. The tab never moves, and never takes the focus, while the tester works in it.
- A new tab opened by `create_project` follows from the start.

### The writing is shown

- New text appears as if typed, with a caret that carries the agent's name. A section takes between half a second and two seconds, whatever its length, so the tab keeps up with the agent.
- A title, a severity and an asset that an agent sets are marked for a moment.
- This is display only. The whole text is stored and is in the editor's document at once, and the part not yet shown is hidden by a decoration. Saving, the PDF, a reload and a crash never see half a text.
- An edit by the tester in that finding shows the rest at once. So does a hidden tab.
- With reduced motion the text appears at once.

### What the agent is doing

- One line in the workspace says who works and on what: "Claude Code is writing Impact in F-002". The name comes from the MCP client.
- Between calls it says that the agent is connected. It goes away when the agent leaves.
- It is announced politely to a screen reader, a line for each step, not for each word.
- The project list marks the project an agent works in.

### Done when

- With a real agent that adds two findings, the maintainer sees each open, its title and severity arrive, and its sections typed one after another, without touching the tab.
- At least one visible step happens for each call, within 300 ms of it.
- Tests cover: following and its stop, a tester's edit during the typing, a reload during the typing, a PDF during the typing, reduced motion, and two agents at once.

## Code

- The server's code is in `server/`. It imports `src/domain`, `src/data/library.ts` and `src/markdown`, none of which may need a browser.
- It is bundled into one file with no runtime dependencies and runs on Node.js 22 or later.
- It uses `@modelcontextprotocol/server`, the current MCP package for TypeScript. Follow its documentation at https://ts.sdk.modelcontextprotocol.io/v2/, not memory.
- `FINDINGSMITH_NO_OPEN=1` keeps it from opening a browser. On a computer with no display it prints the address instead.
- Linux, macOS and Windows are supported.

## M1 is done when

- A real MCP client starts `findingsmith mcp` from the built file, calls `create_project` and `add_finding`, and the finding appears in an open tab without a reload.
- The tester edits that finding, reloads and still sees the edit. The PDF downloads.
- The MCP process is stopped, and the tab still saves and downloads.
- The server is killed during use. No confirmed write is lost.
- Tests cover the secret, `Host`, `Origin`, a used code, an expired code and an ID that is not a UUID.
- The website build behaves as before, with its existing tests unchanged.

## M2 is done when

- Every tool has a test through a real MCP client.
- A test changes a finding in the tab between an agent's read and its write, and the tester's text survives.
- Two MCP processes add 20 findings each at the same time. All 40 are stored with different IDs.
- Claude Code, set up only with the documented command, writes a report of three findings from an empty folder, and its PDF is read page by page.
