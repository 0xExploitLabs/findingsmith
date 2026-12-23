import type { ReactNode } from "react";
import { APP_NAME } from "../brand";
import { FAQ } from "../data/faq";
import { Compare } from "./Compare";
import { Cvss } from "./Cvss";
import { Faq } from "./Faq";
import { Library } from "./Library";
import { SITE_PAGES } from "./links";
import { Mcp } from "./Mcp";
import { NotFound } from "./NotFound";

/**
 * A page of the site that is plain HTML, written when the site is built: it
 * has its own address and no script runs on it. (The app, landing page
 * included, is index.html.)
 *
 * To add one, name it in links.ts, write its body as a component and list it
 * in `PAGES`. The build (render.tsx) writes its file and its head, and puts it
 * in the sitemap; the footer links to it.
 */
interface PageText {
  title: string;
  description: string;
  body: ReactNode;
}

export interface ListedPage extends PageText {
  /**
   * Its address on the site, ending in a slash: "/compare/" is written to
   * compare/index.html, which the host serves at that address.
   */
  path: `/${string}/`;
  /** What links to it say, its breadcrumb included. */
  label: string;
  /** What the page says, as schema.org data. Its breadcrumb is added for it. */
  data?: object;
}

/** What the site's host answers an address without a file with. Search engines are kept off it. */
export interface MissingPage extends PageText {
  path: "/404.html";
}

export const PAGES: ListedPage[] = [
  {
    ...SITE_PAGES.compare,
    title: `SysReptor, Ghostwriter, PwnDoc, Dradis and ${APP_NAME} compared`,
    description:
      "Pentest report tools side by side: where each one runs, what the report comes out as, whether a team can write together, and when to choose which.",
    body: <Compare />,
  },
  {
    ...SITE_PAGES.library,
    title: `Pentest finding library: write-ups with CWE and CVSS - ${APP_NAME}`,
    description:
      "Every write-up in the library, by kind of test: web, API, network, Active Directory, cloud and mobile. Each with its severity, CVSS score and CWE.",
    body: <Library />,
  },
  {
    ...SITE_PAGES.cvss,
    title: `CVSS 3.1 and 4.0 in a pentest report - ${APP_NAME}`,
    description:
      "How to score a pentest finding with CVSS 3.1 or 4.0, what changed between them, what to print beside the score, and what the app does with a vector.",
    body: <Cvss />,
  },
  {
    ...SITE_PAGES.mcp,
    title: `Pentest report MCP server for AI agents - ${APP_NAME}`,
    description:
      "An MCP server that lets an AI agent such as Claude Code write pentest findings into a report on your computer, while you watch, edit and download the PDF. Free and open source.",
    body: <Mcp />,
  },
  {
    ...SITE_PAGES.faq,
    title: `Questions and answers - ${APP_NAME}`,
    description: `Where your data is kept, how an AI agent writes the report, whether ${APP_NAME} works offline, which CVSS versions it scores, Word export, templates, team use and the licence.`,
    body: <Faq />,
    data: {
      "@type": "FAQPage",
      mainEntity: FAQ.flatMap(({ questions }) => questions).map(({ question, answer }) => ({
        "@type": "Question",
        name: question,
        acceptedAnswer: { "@type": "Answer", text: answer },
      })),
    },
  },
];

export const MISSING_PAGE: MissingPage = {
  path: "/404.html",
  title: `Page not found - ${APP_NAME}`,
  description: `There is no page at this address on ${APP_NAME}.`,
  body: <NotFound />,
};
