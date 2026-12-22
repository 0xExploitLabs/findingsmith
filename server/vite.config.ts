import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));

/** Bundles the `findingsmith` command, with all it needs, into one file that Node.js runs. */
export default defineConfig({
  root,
  publicDir: false,
  define: { __VERSION__: JSON.stringify(version) },
  ssr: { noExternal: true },
  build: {
    ssr: "server/main.ts",
    target: "node22",
    outDir: "dist-server",
    emptyOutDir: true,
    license: { fileName: "licenses.md" },
    rollupOptions: {
      output: {
        entryFileNames: "findingsmith.mjs",
        banner: "#!/usr/bin/env node",
        codeSplitting: false,
      },
    },
  },
});
