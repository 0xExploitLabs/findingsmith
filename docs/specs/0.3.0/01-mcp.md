# Local server and MCP tools

A tester adds one MCP server to their agent.
The agent creates a report and adds findings, which appear in an open Findingsmith tab as they are written.
The tester edits them and downloads the PDF from that tab.

## Commands

The npm package is `@0xexploitlabs/findingsmith` and its command is `findingsmith`.
Without installing it, `npx -y @0xexploitlabs/findingsmith` stands for `findingsmith` below.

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
- It writes its port, process ID, version, key and secret to `server.json` in the data folder, readable by the owner only. It answers nothing before that.
- The key stays the same for as long as the data folder does. The secret is made from it and is new at each start.
- Two processes that start it at the same moment end up with one server.
- It exits after 30 minutes with no open tab and no connected MCP process.
- A newer `findingsmith` replaces an older running server. The open tab reconnects by itself.
- A stale `server.json`, left by a crash, is detected and replaced. A process ID alone is not proof: the server must answer a challenge with its key.
- A server that is there and does not answer is not replaced. The command says so, with its process ID.
- Before each write the server checks that `server.json` still names it. One that was replaced writes nothing more and stops.

## Storage

The data folder is `$FINDINGSMITH_HOME`, or `~/.findingsmith`.
Folders have mode 0700 and files 0600.

The disk holds the only copy. The tab keeps no report in IndexedDB in local mode, so there are no two copies to merge.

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
- When the server cannot be reached, the app says so, keeps the unsaved edit and saves it once the server is back, also when the tester has left that screen.
- A copy of a project, as a file or a duplicate, is refused while a part of the project cannot be read.
- A save changes only what the tester changed. See "Two writers".

### Two writers

The tester and an agent can write to one finding, or to the report, at the same time. No write that was confirmed is lost by it.

- The tab sends each edit with the record it started from. The local server compares the two with what is stored now and joins them. It does this in the project's turn, and nowhere else.
- What only one side changed is taken from that side. This goes for each field, and in the text for each `##` section.
- In the same field or section the tester's stands. The CVSS vector, the severity and the reason for another severity count as one field.
- A heading the tester renamed keeps its new name. Text an agent wrote under the old name meanwhile comes back under the old name, beside it. A section the tester removed comes back only when an agent wrote new text in it.
- An edit that was cut off by a reload or a closed tab is kept with the record it started from, for each tab on its own, and joined in the same way. One whose project is not in the data folder waits 30 days for its own to be served again. It is left out when a person has edited the record since.
- An agent's next call on a finding says what others have changed in it since its last call.
- Text that arrives in the editor leaves the tester's cursor, selection, place on the screen and Undo alone.

The website keeps its projects in the browser, where no agent writes. Nothing is joined there.

## Safety

The threat is another website, another program on the network, or another user of the same computer reaching client findings through the local port.

- Every API request needs the secret in an `Authorization` header, but three: exchanging the one-time code for it, a challenge by which the server proves itself, and a tab's own proof that it knows the secret, for which it gets the key. No cookie is used, because cookies are shared between ports.
- The browser gets the secret by exchanging a one-time code from the address it was opened with. The code is in the part after `#`, works once and expires after 60 seconds.
- Every user can read the arguments of a program. On Linux and macOS the browser is therefore given a file, readable by the owner only, that leads to that address.
- The tab has the secret and the key in memory only. For the next page the browser keeps the secret as a `CryptoKey` that cannot be exported, in IndexedDB, which is separate for each port. A page can sign with it, and none can read it.
- The tab sends neither the secret, nor a proof of it, nor any text until the server has proved itself, when the page opens and again after each sign that it went away. The proof holds for one port, so a program on the old port cannot use the answer of the server on its new one.
- With the key an open tab works out the secret of the next start by itself. A page loaded after a restart needs a tab that did, or a new code.
- A request whose `Host` is not `127.0.0.1` or `localhost` with the right port is refused. This stops DNS rebinding.
- A request with a foreign `Origin` is refused, and no CORS header is ever sent.
- The served page has a content security policy that lets it load from and connect to its own origin only. An image address in text written by an agent therefore cannot send anything out.
- Request bodies have a size limit.
- The server makes no outgoing request.

What is left:

- A program that has the port can serve a page of its own there. If the tester loads that address, the page can read edits that this browser had not saved yet, and can stay in the browser for that address. What it finds of the secret cannot be read, and opens nothing any more.
- Between the moment the server ends and the moment the tab notices, a few milliseconds, a program that takes the port at once can receive a request.
- A program that runs as the tester, or as root, can read the data folder itself.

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
- Every call on a finding says what others have changed in it since the agent's last call, from `changesBetween`.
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
- `write_section` writes only in the finding that the agent was given under that ID. When the tester has renumbered, or the agent was given nothing in this session, it writes nothing and says which finding is which.
- Text that would not stay one section, or that the report would not print, is refused: HTML outside of code, a `##` heading, a code block that is not closed, a fence inside a block of the same fence. The report's own parser decides.
- `write_section` replaces nothing that somebody else wrote. A section that already has text needs the finding's revision, as `update_finding` does.
- The instructions tell the agent to add a finding first and then write its sections one at a time, in order.
- The input schema of `add_finding` says that it needs a CVSS vector or a severity, so an agent does not learn it from an error. It is one required field, `rating`, that takes either: the Claude API does not accept a schema that says "one of these two fields".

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
