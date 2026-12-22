import { spawn } from "node:child_process";
import type { ServerFile } from "./running";

/** The address of a place in the app. It opens in a tab that has been let in before. */
export const addressOf = ({ port }: Pick<ServerFile, "port">, place = "/projects"): string =>
  `http://127.0.0.1:${port}/#${place}`;

/** The address that lets a new tab in, once. The code is after the #, which a browser never sends. */
export const addressWith = (code: string, server: Pick<ServerFile, "port">, place?: string) =>
  addressOf(server, `code=${code}&to=${place ?? "/projects"}`);

function opener(url: string): [string, string[]] | undefined {
  if (process.env.FINDINGSMITH_NO_OPEN) return undefined;
  if (process.platform === "darwin") return ["open", [url]];
  if (process.platform === "win32") return ["rundll32", ["url.dll,FileProtocolHandler", url]];
  return process.env.DISPLAY || process.env.WAYLAND_DISPLAY ? ["xdg-open", [url]] : undefined;
}

/** Opens the tester's browser. False when it was told not to, there is no display or no browser. */
export function openBrowser(url: string): Promise<boolean> {
  const command = opener(url);
  if (!command) return Promise.resolve(false);
  return new Promise((resolve) => {
    const browser = spawn(...command, { detached: true, stdio: "ignore" });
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
