# Agent setup

A tester copies one sentence from the site and pastes it into their AI agent. The agent reads a page of steps and adds the Findingsmith MCP server to its own settings.

## The page

`public/agent-setup/prompt.md`, served at `https://findingsmith.0xexploitlabs.org/agent-setup/prompt.md`.

- The command is `npx --fetch-retries=0 -y @0xexploitlabs/findingsmith@latest mcp`. [04-release.md](04-release.md) says why. The server is named `findingsmith`.
- One set of steps for every agent. It names no agent and lists no settings files, which change without notice. It gives the server's name, command and arguments, and the agent uses its own command or format.
- It asks for the Node.js version in `engines` and changes nothing when that is missing.
- It adds one server to the user-level settings, keeps what is there and corrects an entry that is wrong. It installs nothing else.
- An agent that cannot start programs on the tester's computer changes nothing and says why.
- The agent reads the settings back before it says that it worked.
- It tells the tester that reports stay on their computer and that the agent's model receives what the agent reads and writes.

## The pill

`src/features/agent-setup/`.

- On the landing page it is under the two buttons, smaller and quieter than both. Above the headline there is no room: it would move the headline.
- On the projects page it is under the list, for a tester who looks for it later.
- A click copies the sentence. The pill says so for four seconds, in the same width, and a status line says it to a screen reader.
- When the browser refuses the clipboard, a dialog shows the sentence, selected.
- The address in the sentence is that of the site it was copied from, so a preview and a copy hosted elsewhere point at their own page. The local version gives the public site's.
- Pressed before the app has attached, it copies once the app has. If the browser refuses by then, the dialog opens.
- The marks are those of Claude, Codex and Cursor, in their own colours, because people know them without a name. The tooltip names more agents. Every agent named was seen to add the server, or its documentation describes local stdio servers. A phone shows two marks, and a screen under 360px none.

## Done when

- Different agents, each with an empty settings folder, follow the page and write a correct entry. The files are checked, not what the agent says.
- An agent keeps another server that is already there and corrects a wrong `findingsmith` entry.
- Browser tests cover the copy, the refusal, the keyboard and the early press, and that nothing moves.
- The npm package is published. The page must not go live before it, because its command would fail.
