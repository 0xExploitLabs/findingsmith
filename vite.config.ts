import { readFileSync } from "node:fs";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { sitePages } from "./build/pages.ts";
import { CICADA_SHAPE } from "./src/cicada.ts";

/**
 * The faces the first screen is set in, fetched alongside the page instead of
 * after its styles. Without this the words are laid out in a fallback first
 * and jump when the real face arrives.
 */
function preloadFonts(faces: RegExp[]): Plugin {
  return {
    name: "preload-fonts",
    transformIndexHtml: {
      order: "post",
      handler(_html, ctx) {
        return Object.keys(ctx.bundle ?? {})
          .filter((file) => faces.some((face) => face.test(file)))
          .map((file) => ({
            tag: "link",
            attrs: {
              rel: "preload",
              as: "font",
              type: "font/woff2",
              href: `/${file}`,
              crossorigin: "",
            },
            injectTo: "head" as const,
          }));
      },
    },
  };
}

/**
 * The cicada's drawing, held once in every page's HTML for every cicada on
 * the page to point at. In the HTML, it is there before any script, and
 * without one.
 */
function cicadaShape(): Plugin {
  return {
    name: "cicada-shape",
    transformIndexHtml() {
      const drawing = readFileSync(new URL("./src/cicada.svg", import.meta.url), "utf8");
      const d = /\sd="([^"]+)"/.exec(drawing)?.[1];
      if (!d) throw new Error("src/cicada.svg has no path to draw");
      return [
        {
          tag: "svg",
          attrs: { "aria-hidden": "true", width: "0", height: "0", style: "position:absolute" },
          children: [
            {
              tag: "defs",
              children: [{ tag: "path", attrs: { id: CICADA_SHAPE, "fill-rule": "evenodd", d } }],
            },
          ],
          injectTo: "body-prepend",
        },
      ];
    },
  };
}

export default defineConfig({
  // Every page is a file: an address without one is not the app (see sitePages).
  appType: "mpa",
  plugins: [
    react(),
    tailwindcss(),
    preloadFonts([
      /geist-latin-wght-normal.*\.woff2$/,
      /instrument-serif-latin-400-italic.*\.woff2$/,
    ]),
    cicadaShape(),
    sitePages(),
  ],
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 2500,
    // The licenses of the packages in the bundle ask to be passed on with it.
    license: { fileName: "licenses.md" },
    rollupOptions: {
      // The site, and the page the landing page's demo runs in.
      input: { main: "index.html", demo: "demo.html" },
    },
  },
  test: {
    include: ["src/**/*.test.ts", "server/**/*.test.ts"],
    environment: "node",
  },
});
