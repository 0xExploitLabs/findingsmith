import type { ReactNode } from "react";
import { APP_NAME } from "../brand";
import { SiteFooter } from "../features/projects/SiteFooter";
import {
  BAR_ACTION,
  BAR_CELL,
  BAR_MARK,
  BAR_PIECE,
  BAR_ROW,
  PAGE_PARTS,
  siteButton,
} from "../features/projects/site";
import { href } from "../state/router";
import { cx } from "../ui/primitives";
import { Cicada } from "../ui/Wordmark";

/** Where a page's content starts, for the link that skips the bar. */
const CONTENT = "content";

/**
 * The frame of a plain page: the site's bar and footer, drawn without a
 * script. The bar's links lead to the parts of the landing page. On a phone,
 * where the bar has no room for them, the footer is the way around.
 */
export function PageShell({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-full flex-col [--site-bar:72px]">
      <a
        href={`#${CONTENT}`}
        className={siteButton(
          "soft",
          "pointer-events-none fixed top-[19px] left-6 z-30 opacity-0 shadow-float focus-visible:pointer-events-auto focus-visible:opacity-100",
          "sm",
        )}
      >
        Skip to content
      </a>
      <header className="site-bar pointer-events-none sticky top-0 z-20 h-(--site-bar) shrink-0">
        <div className={BAR_ROW}>
          <a href="/" aria-label={`${APP_NAME}, home`} className={BAR_MARK}>
            <Cicada className="h-[11px]" />
            <span className="text-[13.5px] font-semibold tracking-[-0.015em]">{APP_NAME}</span>
          </a>
          <nav aria-label="Main" className={cx(BAR_PIECE, "max-md:hidden")}>
            {PAGE_PARTS.map(([id, label]) => (
              <a key={id} href={`/#${id}`} className={cx(BAR_CELL, "px-[18px] max-lg:px-3")}>
                {label}
              </a>
            ))}
          </nav>
          <div className={cx(BAR_PIECE, "justify-self-end lg:col-start-3")}>
            <a href={`/${href({ name: "projects" })}`} className={BAR_ACTION}>
              Open the app
            </a>
          </div>
        </div>
      </header>
      <main id={CONTENT} tabIndex={-1} className="flex-1 scroll-mt-(--site-bar) outline-none">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
