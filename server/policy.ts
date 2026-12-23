import { createHash } from "node:crypto";

/**
 * What a page may load and connect to: its own address, and what it made
 * itself. The scripts written into the HTML are allowed by their hashes;
 * styles may be inline because the editor writes its own.
 *
 * A report can name an image anywhere, and nothing is fetched from there: who
 * has the image would learn that the report was opened. The landing page of the
 * website (`site`) holds the demo in a frame.
 */
export function policyFor(pages: string[], { site = false } = {}): string {
  const scripts = pages
    .flatMap((html) => [...html.matchAll(/<script(?![^>]*\ssrc=)([^>]*)>([\s\S]*?)<\/script>/g)])
    // Data for search engines is no script.
    .filter(([, attributes = ""]) => !attributes.includes("application/ld+json"))
    .map(([, , code = ""]) => `'sha256-${createHash("sha256").update(code).digest("base64")}'`);
  return [
    "default-src 'none'",
    // The PDF's layout engine is WebAssembly.
    `script-src 'self' ${[...new Set(scripts), "'wasm-unsafe-eval'"].join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self' data: blob:",
    "worker-src 'self' blob:",
    ...(site ? ["frame-src 'self'"] : []),
    "base-uri 'none'",
    "form-action 'none'",
    `frame-ancestors ${site ? "'self'" : "'none'"}`,
  ].join("; ");
}
