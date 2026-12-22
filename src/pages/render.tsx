import { StrictMode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { prerender } from "react-dom/static";
import { App } from "../App";
import { APP_NAME, ORG_NAME, SITE_URL } from "../brand";
import { type ListedPage, MISSING_PAGE, type MissingPage, PAGES } from "./pages";

type StaticPage = ListedPage | MissingPage;

/*
 * The site's pages as HTML, drawn in Node when the site is built
 * (build/pages.ts runs this), from the components the browser draws them with.
 */

/** A plain page: the file it is written to, its own part of the head, and its body. */
export interface PageFile {
  name: string;
  head: string;
  body: string;
}

export interface Site {
  /** The landing page, as the app first draws it: the app attaches to this HTML. */
  landing: string;
  pages: PageFile[];
  sitemap: string;
}

async function renderLanding(): Promise<string> {
  const failures: unknown[] = [];
  const { prelude } = await prerender(
    <StrictMode>
      <App />
    </StrictMode>,
    {
      // In one piece, the tour included: nothing is left for a script to move into place.
      progressiveChunkSize: Number.POSITIVE_INFINITY,
      onError: (error) => {
        failures.push(error);
      },
    },
  );
  // React leaves a part that fails for the browser to draw, without a word. Here it stops the build.
  if (failures.length > 0) {
    throw new Error("The landing page could not be drawn ahead of time", { cause: failures[0] });
  }
  return new Response(prelude).text();
}

const fileOf = (path: StaticPage["path"]) =>
  (path.endsWith("/") ? `${path}index.html` : path).slice(1);

/** Data for search engines, as JSON inside a script element: "<" could end the element early. */
function StructuredData({ data }: { data: object }) {
  const json = JSON.stringify({ "@context": "https://schema.org", ...data });
  return (
    <script
      type="application/ld+json"
      // biome-ignore lint/security/noDangerouslySetInnerHtml: the site's own data, escaped above
      dangerouslySetInnerHTML={{ __html: json.replaceAll("<", "\\u003c") }}
    />
  );
}

/** The trail each page shows over its title. */
const breadcrumb = ({ label, path }: ListedPage) => ({
  "@type": "BreadcrumbList",
  itemListElement: [
    { "@type": "ListItem", position: 1, name: APP_NAME, item: `${SITE_URL}/` },
    { "@type": "ListItem", position: 2, name: label, item: `${SITE_URL}${path}` },
  ],
});

/** What only a page that can be found has in its head. */
function ListedHead({ page }: { page: ListedPage }) {
  const url = `${SITE_URL}${page.path}`;
  return (
    <>
      <link rel="canonical" href={url} />
      <meta property="og:title" content={page.title} />
      <meta property="og:description" content={page.description} />
      <meta property="og:site_name" content={`${APP_NAME} by ${ORG_NAME}`} />
      <meta property="og:url" content={url} />
      <meta property="og:type" content="website" />
      <meta property="og:image" content={`${SITE_URL}/og.png`} />
      <meta name="twitter:card" content="summary_large_image" />
      <StructuredData data={breadcrumb(page)} />
      {page.data ? <StructuredData data={page.data} /> : null}
    </>
  );
}

function PageHead({ page }: { page: StaticPage }) {
  return (
    <>
      <title>{page.title}</title>
      <meta name="description" content={page.description} />
      {page.path === "/404.html" ? (
        <meta name="robots" content="noindex" />
      ) : (
        <ListedHead page={page} />
      )}
    </>
  );
}

const renderPage = (page: StaticPage): PageFile => ({
  name: fileOf(page.path),
  head: renderToStaticMarkup(<PageHead page={page} />),
  body: renderToStaticMarkup(page.body),
});

/** Every address a search engine should know: the app's, then each page's. */
function sitemap(pages: ListedPage[]): string {
  const paths = ["/", ...pages.map((page) => page.path)];
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...paths.map((path) => `  <url><loc>${SITE_URL}${path}</loc></url>`),
    "</urlset>",
    "",
  ].join("\n");
}

export async function renderSite(): Promise<Site> {
  return {
    landing: await renderLanding(),
    pages: [...PAGES, MISSING_PAGE].map(renderPage),
    sitemap: sitemap(PAGES),
  };
}
