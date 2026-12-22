# README and wording

The README is about 240 lines and explains every feature before it says how to start.
A visitor should learn what Findingsmith is, see it and open it within one screen.

## New README, in this order

1. The banner, then two sentences: what it is and who it is for.
2. A link to open the app, and the screenshot.
3. What it does, in at most eight one-line points.
4. Use it with an AI agent: the setup command, one example request, and what the agent's model can see.
5. Your data: where projects are stored on the website and in local mode, and how to back them up.
6. How it compares: three sentences and the link to the comparison page.
7. Run it yourself, contributing, security and license, each a few lines.

At most 120 lines.
The section on releasing moves to `CONTRIBUTING.md`, whole.
The order of the PDF, the severity scale and the long feature descriptions are removed when a page on the site already has them, and move there when none does.

## Wording that MCP makes false

An agent's model reads what the agent reads and writes, and a cloud model receives it.
"Nothing leaves your browser" stays true for the website, and is not true for a report an agent writes.

- State the difference in the README, `llms.txt` and the questions page.
- Check every use of "no server", "never leaves" and "nothing leaves" in `index.html`, `public/llms.txt` and `src`. Change a line only where it is now false.
- Add a question to the questions page: "Can an AI agent write the report?"
- The comparison page says Findingsmith has no API. Say what MCP offers.
- The repository description says "Offline". Propose the new text to the maintainer; do not change it.

## User docs

Setup and the list of tools also go in the organisation's user docs. The README stands on its own.

## Done when

- Every command in the README was run as written.
- Every claim was checked against the app.
- The links work and the page was read on GitHub in light and dark.
