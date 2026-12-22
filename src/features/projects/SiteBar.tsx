import type { ReactNode, RefObject } from "react";
import { APP_NAME } from "../../brand";
import { href } from "../../state/router";
import { cx } from "../../ui/primitives";
import { ThemeToggle } from "../../ui/ThemeToggle";
import { Cicada } from "../../ui/Wordmark";
import { BAR_BLOCK, BAR_LABEL, MENU_ID, PAGE_PARTS, type PartId } from "./site";

/** One of the bar's pieces: a solid box of its own, with the page running past it on every side. */
const PIECE =
  "bar-piece pointer-events-auto flex items-center gap-0.5 rounded-lg border border-line bg-surface-1 p-px text-ink";

/** What a piece holds sits 2px inside its edge. */
const BLOCK = cx(BAR_BLOCK.page, BAR_LABEL, "flex h-[38px] items-center");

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
      <div className="relative z-10 mx-auto flex max-w-[1240px] items-center justify-between gap-2 px-6 pt-4 max-md:px-4 lg:grid lg:grid-cols-[1fr_auto_1fr]">
        <a
          href={href({ name: "home" })}
          aria-label={`${APP_NAME}, home`}
          className={cx(PIECE, "h-[42px] gap-2 justify-self-start px-3.5 max-md:h-12")}
        >
          <Cicada flap="greet" className="h-[11px]" />
          {/* The narrowest phones keep the mark and leave its name to the menu. */}
          <span className="text-[13.5px] font-semibold tracking-[-0.015em] max-[339px]:hidden">
            {APP_NAME}
          </span>
        </a>
        {home ? (
          <nav aria-label="Main" className={cx(PIECE, "max-md:hidden")}>
            {PAGE_PARTS.map(([id, label]) => (
              <a
                key={id}
                href={`#${id}`}
                aria-current={part === id ? "location" : undefined}
                className={cx(BLOCK, "group relative px-[18px] max-lg:px-3")}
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
        <div className={cx(PIECE, "justify-self-end lg:col-start-3")}>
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
                  className={cx(BLOCK, "px-[18px] max-lg:px-3 max-md:hidden")}
                >
                  Projects
                </a>
              ) : null}
              {/* The menu carries the action at its foot, so the bar's melts into the sheet. */}
              <button
                type="button"
                onClick={onNewProject}
                className={cx(
                  BAR_LABEL,
                  "field-action flex h-[38px] select-none items-center rounded-md bg-field px-4 text-on-field transition-[scale,background-color,opacity,visibility] duration-(--dur-press) ease-(--ease-enter) active:scale-[0.97] max-md:h-11 max-md:px-3.5",
                  menuOpen && "invisible opacity-0",
                )}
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
