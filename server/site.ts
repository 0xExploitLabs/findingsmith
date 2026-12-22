import { readdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { extname, join, sep } from "node:path";
import { LOCAL_MARK } from "../src/data/localApi";
import { policyFor } from "./policy";

/*
 * The app's own files, as the website's build wrote them. The page is marked
 * as local, which is how the app knows to keep its projects through this
 * server.
 */

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ttf": "font/ttf",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
};

export interface Page {
  status: number;
  headers: Record<string, string>;
  body: Buffer | string;
}

/** Reads the app's folder once: only a file that was in it then is ever served. */
export function openSite(appDir: string) {
  const files = new Map<string, string>();
  for (const entry of readdirSync(appDir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    files.set(path.slice(join(appDir, sep).length).split(sep).join("/"), path);
  }
  if (!files.has("index.html")) throw new Error(`${appDir} does not hold the built app.`);

  const fileAt = (address: string): string | undefined => {
    let name: string;
    try {
      name = decodeURIComponent(address).replace(/^\/+|\/+$/g, "");
    } catch {
      return undefined;
    }
    return [name, `${name}/index.html`, `${name}.html`, ...(name ? [] : ["index.html"])].find((n) =>
      files.has(n),
    );
  };

  return async (address: string): Promise<Page> => {
    const name = fileAt(address);
    const file = files.get(name ?? "404.html");
    if (!file) return { status: 404, headers: { "content-type": "text/plain" }, body: "Not found" };
    const type = TYPES[extname(file)] ?? "application/octet-stream";
    const status = name ? 200 : 404;
    if (extname(file) !== ".html") {
      // The build names its own files by their contents.
      const cache = name?.startsWith("assets/") ? "max-age=31536000, immutable" : "no-cache";
      const headers = { "content-type": type, "cache-control": cache };
      return { status, headers, body: await readFile(file) };
    }
    const html = await readFile(file, "utf8");
    const body = name === "index.html" ? html.replace("<html ", `<html ${LOCAL_MARK} `) : html;
    return {
      status,
      headers: {
        "content-type": type,
        "cache-control": "no-store",
        "content-security-policy": policyFor([body]),
      },
      body,
    };
  };
}
