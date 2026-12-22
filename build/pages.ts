import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createServer, isRunnableDevEnvironment, type Plugin, type Rollup } from "vite";

/*
 * Writes the site's pages as HTML when the site is built, so a reader that
 * runs no script gets the words: the landing page into index.html, where the
 * app attaches to it, and each plain page (src/pages/pages.tsx) into a file
 * of its own, made from index.html without the app's script.
 *
 * index.html marks its parts for this:
 *   <!--page-->                 where a page's body goes;
 *   <!--app:head-->…<!--/app:head-->  the app's own title and tags, which a plain page replaces with its own;
 *   <!--app:only-->…<!--/app:only-->  what only the app's page has;
 * and its script has a comment, "landing:code", where the list of the landing
 * page's code files goes.
 */

const ENTRY = "/src/pages/render.tsx";
type Entry = typeof import("../src/pages/render");
type PageFile = import("../src/pages/render").PageFile;

const BODY = "<!--page-->";
const region = (name: string) =>
  new RegExp(`[ \\t]*<!--${name}-->[\\s\\S]*?<!--/${name}-->\\n?`, "g");
const MARKS = /[ \t]*<!--\/?app:(?:head|only)-->\n?/g;
/** What Vite adds to the head for the app's script. */
const APP_SCRIPT =
  /[ \t]*<(?:script type="module"|link rel="modulepreload")[^>]*>(?:<\/script>)?\n?/g;

/** The HTML with every stretch the pattern matches left out. */
const without = (html: string, pattern: RegExp) => html.split(pattern).join("");

function fill(html: string, body: string): string {
  if (!html.includes(BODY)) throw new Error(`index.html has no ${BODY} for a page's body`);
  return html.replace(BODY, () => body);
}

const LANDING = "/src/features/home/Home.tsx";
const LANDING_CODE = "/*landing:code*/";

/** The files that hold a lazily loaded part of the app, and all they import, that `html` does not already load. */
function codeOf(bundle: Rollup.OutputBundle, source: string, html: string): string[] {
  const files = new Set<string>();
  const add = (name: string) => {
    const file = bundle[name];
    if (file?.type !== "chunk" || files.has(name)) return;
    files.add(name);
    file.imports.forEach(add);
  };
  const part = Object.values(bundle).find(
    (file) => file.type === "chunk" && file.facadeModuleId?.endsWith(source),
  );
  if (!part) throw new Error(`The build has no file of its own for ${source}`);
  add(part.fileName);
  return [...files].filter((name) => !html.includes(name));
}

function appPage(template: string, landing: string, code: string[]): string {
  if (!template.includes(LANDING_CODE)) throw new Error(`index.html has no ${LANDING_CODE}`);
  const html = without(template, MARKS).replace(LANDING_CODE, () =>
    JSON.stringify(code).slice(1, -1),
  );
  return fill(html, landing);
}

function plainPage(template: string, page: PageFile): string {
  const own = template.replace(region("app:head"), () => `    ${page.head}\n`);
  const html = without(without(own, region("app:only")), APP_SCRIPT);
  if (/<script[^>]*\bsrc=/.test(html)) {
    throw new Error(`${page.name} would load the app's script: Vite's tags have changed`);
  }
  return fill(html, page.body);
}

/** Runs the site's own code in Node, through Vite, to draw its pages. */
async function drawSite(mode: string) {
  const server = await createServer({
    mode,
    appType: "custom",
    logLevel: "warn",
    server: { middlewareMode: true, hmr: false, watch: null, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  try {
    const node = server.environments.ssr;
    if (!isRunnableDevEnvironment(node)) throw new Error("Vite cannot run the site's code in Node");
    const { renderSite } = await node.runner.import<Entry>(ENTRY);
    return await renderSite();
  } finally {
    await server.close();
  }
}

/** Whether the built site has a file or a folder at an address. One that cannot be read has none. */
function hasFile(outDir: string, url: string): boolean {
  try {
    return existsSync(join(outDir, decodeURIComponent(url.split("?")[0] ?? "/")));
  } catch {
    return false;
  }
}

export function sitePages(): Plugin {
  let mode = "production";
  let outDir = "dist";
  let base = "/";
  return {
    name: "site-pages",
    enforce: "post",
    configResolved(config) {
      mode = config.mode;
      base = config.base;
      outDir = resolve(config.root, config.build.outDir);
    },
    async generateBundle(_options, bundle) {
      const index = bundle["index.html"];
      if (index?.type !== "asset")
        throw new Error("The build has no index.html to make pages from");
      const template = String(index.source);
      const site = await drawSite(mode);
      const code = codeOf(bundle, LANDING, template).map((name) => base + name);
      index.source = appPage(template, site.landing, code);
      for (const page of site.pages) {
        this.emitFile({ type: "asset", fileName: page.name, source: plainPage(template, page) });
      }
      this.emitFile({ type: "asset", fileName: "sitemap.xml", source: site.sitemap });
    },
    // The preview answers as the site's host does (wrangler.jsonc): an address
    // with no file gets the 404 page, with that status.
    configurePreviewServer(server) {
      return () => {
        server.middlewares.use((req, res, next) => {
          if (hasFile(outDir, req.url ?? "/")) return next();
          res.statusCode = 404;
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.end(readFileSync(join(outDir, "404.html")));
        });
      };
    },
  };
}
