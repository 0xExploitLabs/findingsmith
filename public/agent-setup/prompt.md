# Set up Findingsmith for an AI agent

These steps are for you, the user's AI agent. They work with any agent that can start a local MCP server over stdio.

Findingsmith writes penetration test reports. Its MCP server runs on the user's computer. With it you write findings into a report while the user watches in a browser tab.

You will add one MCP server to the user's settings. Install nothing else and change no other setting. If a step fails, show the user the error and stop.

## 1. Check that it can work here

- You must be able to start programs on the computer where the user's browser runs. If you cannot, or if you run in a container or in the cloud, change nothing and tell the user why.
- Run `node --version`. Findingsmith needs Node.js 22 or later. If it is missing or older, change nothing, tell the user, and point them to https://nodejs.org.

## 2. Add the server

What to add:

- Name: `findingsmith`
- Type: a local server over stdio
- Command: `npx`
- Arguments: `--fetch-retries=0`, `-y`, `@0xexploitlabs/findingsmith@latest`, `mcp`

Keep all four arguments, in this order. `@latest` starts the newest version, and `--fetch-retries=0` lets the server start without a network once it has been downloaded.

Many agents write it like this:

```json
{
  "mcpServers": {
    "findingsmith": {
      "command": "npx",
      "args": ["--fetch-retries=0", "-y", "@0xexploitlabs/findingsmith@latest", "mcp"]
    }
  }
}
```

This is an example. Key names and layout differ between agents: some use a list, another key, a required type or another file format. Write the entry in the format of the agent you are setting up.

How to add it:

1. If the agent has a command for adding an MCP server, use it.
2. If not, edit the agent's own MCP settings file.
3. If you are not sure of the command, the file or the format, read the agent's built-in help or its official documentation first. Do not guess.

Where to add it: in the user-level settings, so it works in every folder. A command may write to the current project unless you tell it otherwise, so check. If there are only project settings, use those and tell the user.

Keep every server and setting that is already there. If there is already a server named `findingsmith`, correct it instead of adding a second one.

## 3. Check the result

List the MCP servers, or read the settings back. Say that it worked only after you have seen the entry there. Do not run the command yourself: it waits for an agent to talk to it.

## 4. Tell the user

- What you added and in which file.
- Whether they must restart you, start a new session or reload before it works. The first start downloads the `@0xexploitlabs/findingsmith` package from npm.
- Reports made this way are stored on their computer, and Findingsmith does not upload them. Your AI model does receive what you read and write, so they should check that their client allows that.
- One request to try next: "Create a Findingsmith report called Demo web test and add a finding for reflected XSS in the search field of https://app.example.com."
