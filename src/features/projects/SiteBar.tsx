import type { ReactNode, RefObject } from "react";
import { APP_NAME } from "../../brand";
import { href } from "../../state/router";
import { cx } from "../../ui/primitives";
import { ThemeToggle } from "../../ui/ThemeToggle";
import { Cicada } from "../../ui/Wordmark";
import {
  BAR_ACTION,
  BAR_CELL,
  BAR_MARK,
  BAR_PIECE,
  BAR_ROW,
  MENU_ID,
  PAGE_PARTS,
  type PartId,
} from "./site";

/**
 * The bar over both site pages: three solid pieces on one line, the page
 * showing between them, always in the same place. The mark and name; the
 * page's parts; then the theme, the saved projects and the one action. Where
 * the parts do not fit, a menu button stands for them and opens the menu,
 * which the bar holds as its child: the menu's sheet lies under the pieces.
 */
export function SiteBar({
  current,
  part,
  projectCount,
  bar,
  menuOpen,
  menuButton,
  onMenu,
  onNewProject,
  children,
}: {
  current: "home" | "projects";
  part: PartId | null;
  projectCount: number | null;
  bar: RefObject<HTMLElement | null>;
  menuOpen: boolean;
  menuButton: RefObject<HTMLButtonElement | null>;
  onMenu: () => void;
  onNewProject: () => void;
  children?: ReactNode;
}) {
  const home = current === "home";
  return (
    <header
      ref={bar}
      data-menu={menuOpen ? "" : undefined}
      // The page's scroll padding keeps targets clear of this bar. The bar's own
      // controls sit inside that padding, so they give it back: focusing one
      // (a dialog handing focus back, or Tab) must not scroll the page.
      className="site-bar pointer-events-none sticky top-0 z-20 h-(--site-bar) shrink-0 [&_:is(a,button)]:scroll-mt-[calc(-1*var(--site-bar)-8px)]"
    >
      {/* Three columns once there is room, so the parts sit at the page's centre whatever flanks them; before that, spread evenly. */}
      <div className={BAR_ROW}>
        <a href={href({ name: "home" })} aria-label={`${APP_NAME}, home`} className={BAR_MARK}>
          <Cicada flap="greet" className="h-[11px]" />
          {/* The narrowest phones keep the mark and leave its name to the menu. */}
          <span className="text-[13.5px] font-semibold tracking-[-0.015em] max-[339px]:hidden">
            {APP_NAME}
          </span>
        </a>
        {home ? (
          <nav aria-label="Main" className={cx(BAR_PIECE, "max-md:hidden")}>
            {PAGE_PARTS.map(([id, label]) => (
              <a
                key={id}
                href={`#${id}`}
                aria-current={part === id ? "location" : undefined}
                className={cx(BAR_CELL, "group relative px-[18px] max-lg:px-3")}
              >
                {/* The part being read wears the brand's pixel, in the room before its name. */}
                <span
                  aria-hidden="true"
                  className="absolute top-1/2 left-2 size-1 -translate-y-1/2 bg-accent opacity-0 transition-colors duration-200 ease-(--ease-out) group-hover:bg-on-field group-aria-[current]:opacity-100 max-lg:left-1"
                />
                {label}
              </a>
            ))}
          </nav>
        ) : null}
        <div className={cx(BAR_PIECE, "justify-self-end lg:col-start-3")}>
          {/* On a phone the theme is in the menu, where there is one. */}
          <ThemeToggle
            className={cx(
              "size-[38px]! rounded-md! text-ink! duration-200! ease-(--ease-out)! enabled:hover:bg-field! enabled:hover:text-on-field! max-md:size-11!",
              home && "max-md:hidden",
            )}
          />
          {home ? (
            <>
              {projectCount ? (
                <a
                  href={href({ name: "projects" })}
                  className={cx(BAR_CELL, "px-[18px] max-lg:px-3 max-md:hidden")}
                >
                  Projects
                </a>
              ) : null}
              {/* The menu carries the action at its foot, so the bar's melts into the sheet. */}
              <button
                type="button"
                onClick={onNewProject}
                className={cx(BAR_ACTION, menuOpen && "invisible opacity-0")}
              >
                New project
              </button>
              <button
                ref={menuButton}
                type="button"
                aria-label="Menu"
                aria-expanded={menuOpen}
                aria-controls={MENU_ID}
                onClick={onMenu}
                className="menu-button relative size-11 shrink-0 rounded-md transition-[background-color,scale] duration-(--dur-press) ease-(--ease-enter) active:scale-[0.97] md:hidden"
              >
                <span />
                <span />
              </button>
            </>
          ) : null}
        </div>
      </div>
      {children}
    </header>
  );
}
