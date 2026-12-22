import { spawn } from "node:child_process";
import { join } from "node:path";
import { writeWhole } from "./files";
import type { ServerFile } from "./running";

/** The address of a place in the app. It opens in a tab that has been let in before. */
export const addressOf = ({ port }: Pick<ServerFile, "port">, place = "/projects"): string =>
  `http://127.0.0.1:${port}/#${place}`;

/** The address that lets a new tab in, once. The code is after the #, which a browser never sends. */
export const addressWith = (code: string, server: Pick<ServerFile, "port">, place?: string) =>
  addressOf(server, `code=${code}&to=${place ?? "/projects"}`);

/** What opens the browser on this system. `isPublic`: any user can read what it is asked to open. */
function opener(): { command: string; args: string[]; isPublic: boolean } | undefined {
  if (process.env.FINDINGSMITH_NO_OPEN) return undefined;
  if (process.platform === "darwin") return { command: "open", args: [], isPublic: true };
  if (process.platform === "win32") {
    return { command: "rundll32", args: ["url.dll,FileProtocolHandler"], isPublic: false };
  }
  if (!process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) return undefined;
  return { command: "xdg-open", args: [], isPublic: true };
}

/**
 * Writes a page that goes on to `address`, for its owner's eyes only. It is
 * written over the one before, and what it holds is worthless after a minute.
 */
async function pageTo(address: string, home: string): Promise<string> {
  const path = join(home, "open.html");
  const url = address.replace(/&/g, "&amp;");
  const page = `<!doctype html>
<meta charset="utf-8">
<title>Findingsmith</title>
<meta http-equiv="refresh" content="0;url=${url}">
<a href="${url}">Open Findingsmith</a>
`;
  await writeWhole(path, page, join(home, "tmp"));
  return path;
}

/**
 * Opens the tester's browser at an address that lets it in. False when it was
 * told not to, there is no display or no browser.
 */
export async function openBrowser(address: string, home: string): Promise<boolean> {
  const how = opener();
  if (!how) return false;
  const place = how.isPublic ? await pageTo(address, home) : address;
  return new Promise((resolve) => {
    const browser = spawn(how.command, [...how.args, place], { detached: true, stdio: "ignore" });
    const done = (opened: boolean) => {
      clearTimeout(waiting);
      browser.unref();
      resolve(opened);
    };
    // One that stays is the browser itself, or still starting it.
    const waiting = setTimeout(() => done(true), 3000);
    browser.on("error", () => done(false));
    browser.on("exit", (code) => done(code === 0));
  });
}
