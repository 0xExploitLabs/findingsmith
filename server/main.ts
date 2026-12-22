import { fileURLToPath } from "node:url";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { addressOf, addressWith, openBrowser } from "./browser";
import { createMcpServer, linkToServer } from "./mcp";
import { callServer, dataFolder, ensureServer, stopServer } from "./running";
import { serve } from "./serve";

/** The version in package.json, written in by the build. */
declare const __VERSION__: string;
const version = __VERSION__;
const program = fileURLToPath(import.meta.url);
const appDir = fileURLToPath(new URL("../dist/", import.meta.url));

const HELP = `Findingsmith ${version}: penetration test reports, on this computer.

  findingsmith        Open Findingsmith in the browser
  findingsmith mcp    Let an AI agent write reports, over MCP on stdio
  findingsmith stop   Stop the local server

Reports are files in ~/.findingsmith, or in the folder FINDINGSMITH_HOME names.
FINDINGSMITH_PORT picks the port, 4100 unless it is taken.
FINDINGSMITH_NO_OPEN=1 prints the address instead of opening a browser.`;

async function open(): Promise<void> {
  const home = dataFolder();
  const server = await ensureServer(home, { version, program });
  const { code } = await callServer(server, "newTab", { unlessOpen: false });
  if (!code) throw new Error("The local server gave no address to open.");
  const address = addressWith(code, server);
  if (await openBrowser(address, home)) {
    console.log(`Findingsmith is open at ${addressOf(server)}`);
    // A browser in a sandbox, such as Ubuntu's Firefox, may not read the file it was given.
    console.log(`If no tab came up, open this address within 60 seconds:\n${address}`);
  } else console.log(`Open this address within 60 seconds:\n${address}`);
}

function mcp(): void {
  const home = dataFolder();
  const link = linkToServer(home, { version, program });
  // Started now, so the first tool call does not wait for it. That call says what went wrong, if anything did.
  link.server().catch((error) => console.error(error));
  serveStdio(() => createMcpServer(link, home, version));
  // The agent is gone. Without the link, nothing keeps this process running.
  process.stdin.on("end", () => link.close());
}

async function run([command, ...rest]: string[]): Promise<void> {
  if (rest.length === 0) {
    switch (command) {
      case undefined:
        return open();
      case "mcp":
        return mcp();
      case "stop": {
        const stopped = await stopServer(dataFolder());
        console.log(stopped ? "Findingsmith has stopped." : "Findingsmith was not running.");
        return;
      }
      // Not in the help: how the local server's own process is started.
      case "serve":
        return serve(dataFolder(), { version, appDir });
      case "--version":
      case "-v":
        console.log(version);
        return;
      case "--help":
      case "-h":
      case "help":
        console.log(HELP);
        return;
    }
  }
  console.error(`Unknown command: ${[command, ...rest].join(" ")}\n\n${HELP}`);
  process.exitCode = 2;
}

run(process.argv.slice(2)).catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exitCode = 1;
  // For whoever started the server: on a full disk the log stays empty.
  process.send?.(message, () => process.exit());
});
