<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/0xExploitLabs/findingsmith/main/docs/banner-dark.png">
    <img src="docs/banner-light.png" alt="Findingsmith: pentest reports, written like notes" width="100%">
  </picture>
</p>

# Findingsmith

Findingsmith is a free pentest report generator: write each finding in Markdown, score it with CVSS and download a typeset PDF.
It is for penetration testers who write their own reports.
An AI agent can write the findings too, through an MCP server that runs on your computer.

**[Open Findingsmith](https://findingsmith.0xexploitlabs.org)** in your browser. There is nothing to install and no account.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/0xExploitLabs/findingsmith/main/docs/workspace-dark.png">
    <img src="docs/workspace.png" alt="A finding open in Findingsmith: the write-up under its title, and its severity, status and affected assets beside it" width="100%">
  </picture>
</p>

## What it does

- Shows your Markdown formatted as you type, and takes screenshots pasted into the text.
- Starts a finding from a [library of over 100 write-ups](https://findingsmith.0xexploitlabs.org/library/), or from one you saved yourself.
- Sets the severity from a [CVSS 3.1 or 4.0 vector](https://findingsmith.0xexploitlabs.org/cvss/), with a calculator for 3.1.
- Keeps each finding's ID, such as `F-003`, when you delete another finding or change a severity.
- Lists what the report still lacks, such as a missing remediation, before you send it.
- Prints the retest status of each finding.
- Makes a PDF with your logo and colour, and without the tool's name.
- Lets an AI agent write findings through an [MCP server](https://findingsmith.0xexploitlabs.org/mcp/) while you watch.

## Use it with an AI agent

Your agent writes the report through a Model Context Protocol (MCP) server that runs on your computer.
It has three tools: `create_project`, `add_finding` and `write_section`.
No tool deletes anything.
You need [Node.js](https://nodejs.org) 22 or later and an agent that can start local MCP servers, such as Claude Code.

Paste this into your agent, and it sets itself up:

```text
Read https://findingsmith.0xexploitlabs.org/agent-setup/prompt.md and follow its steps to set up Findingsmith, so that you can write pentest findings into my reports.
```

To set it up by hand, add a local MCP server named `findingsmith` that starts with this command:

```sh
npx --fetch-retries=0 -y @0xexploitlabs/findingsmith@latest mcp
```

Then ask for a report:

> Create a Findingsmith report called Demo web test and add a finding for reflected XSS in the search field of https://app.example.com.

The report opens in your browser, and you see each section being typed.
You can edit it at the same time, and you download the PDF from that tab.
To open your reports later without the agent, run `npx -y @0xexploitlabs/findingsmith`.

The server is also listed on [Glama](https://glama.ai/mcp/servers/0xExploitLabs/findingsmith), a directory of MCP servers that rates each one.

**What the agent's model can see.** The model receives everything the agent reads and writes, including the findings.
If the model runs in the cloud, that text leaves your computer, so check that your client allows it.
The [MCP server page](https://findingsmith.0xexploitlabs.org/mcp/) says what each tool does and what the agent is given from your report.

## Your data

Findingsmith does not upload your reports.

- **On the website**, they are in this browser's storage. Clearing the browser's site data deletes them.
- **With an AI agent**, they are files in `~/.findingsmith` on your computer.

The website and the agent do not share reports.
To back up a report, choose **Export project file** in its menu.
To open it somewhere else, choose **Import project file** there.
A project file from an older version opens in every newer one.
The [questions page](https://findingsmith.0xexploitlabs.org/faq/) covers offline use and more.

## How it compares

SysReptor, Ghostwriter and PwnDoc keep reports on a server, where a team can share them.
Findingsmith is for one tester who writes the whole report, and it has no Word export, scanner import or template editor.
The [comparison page](https://findingsmith.0xexploitlabs.org/compare/) says when to choose each of them, Dradis or a Word template instead.

## Run it yourself

You need Node.js 22 or later and [pnpm](https://pnpm.io/installation).

```sh
git clone https://github.com/0xExploitLabs/findingsmith.git
cd findingsmith
pnpm install
pnpm dev
```

Open the address Vite prints.
To host it, run `pnpm build` and serve the `dist/` folder from any static host.

## Contributing

[CONTRIBUTING.md](CONTRIBUTING.md) says where to start, which checks to run and how to send a change.
A finding you write up often is a good first one.

## Security

Do not report a vulnerability in a public issue. [SECURITY.md](SECURITY.md) says how to report one.

## License

The code is licensed under either of [MIT](LICENSE-MIT) or [Apache-2.0](LICENSE-APACHE), at your option.

The fonts keep their own licenses.
[JetBrains Mono](LICENSES/OFL-1.1-JetBrainsMono.txt), [Noto Sans](LICENSES/OFL-1.1-NotoSans.txt), Geist and Instrument Serif are under the SIL Open Font License 1.1.
0x Sans, used in the PDF and for the report pages shown on the site, is the brand typeface of [0xExploitLabs](https://0xexploitlabs.org) and is not covered by the code license.
