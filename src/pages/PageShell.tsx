import type { ReactNode } from "react";
import { BarParts, SiteBar } from "../features/projects/SiteBar";
import { SiteFooter } from "../features/projects/SiteFooter";
import { SKIP_LINK, siteButton } from "../features/projects/site";
import { href } from "../state/router";
import { cx } from "../ui/primitives";

/** Where a page's content starts, for the link that skips the bar. */
const CONTENT = "content";

/**
 * The frame of a plain page: the site's bar and footer, drawn without a
 * script, so without the theme switch. The bar's links lead to the parts of
 * the landing page. On a phone, where the bar has no room for them, the footer
 * is the way around.
 */
export function PageShell({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-full flex-col">
      <a href={`#${CONTENT}`} className={siteButton("soft", cx(SKIP_LINK, "fixed"), "sm")}>
        Skip to content
      </a>
      <SiteBar home="/" parts={<BarParts page="/" />}>
        <a
          href={`/${href({ name: "projects" })}`}
          className={siteButton("solid", "-mr-[5px] md:-mr-[7px]", "sm")}
        >
          Open the app
        </a>
      </SiteBar>
      <main id={CONTENT} tabIndex={-1} className="flex-1 scroll-mt-(--site-bar) outline-none">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
