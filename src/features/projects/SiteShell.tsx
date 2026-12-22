import {
  type MouseEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { href, type Route } from "../../state/router";
import { reducedMotion } from "../../ui/motion";
import { cx } from "../../ui/primitives";
import type { SmoothScroll } from "../../ui/smoothScroll";
import { ThemeToggle } from "../../ui/ThemeToggle";
import { BAR_TEXT, BarParts, SiteBar } from "./SiteBar";
import { SiteFooter } from "./SiteFooter";
import { SiteMenu } from "./SiteMenu";
import { importFile } from "./shared";
import { MENU_ID, PAGE_PARTS, type PartId, SKIP_LINK, siteButton } from "./site";

/**
 * Eases the wheel on a site page, once the code for it has loaded. With
 * reduced motion, or if it never loads, the page scrolls natively.
 */
function useSmoothScroll(
  scroller: RefObject<HTMLElement | null>,
  content: RefObject<HTMLElement | null>,
  /** Something covers the page: it holds still until that is gone. */
  held: boolean,
): RefObject<SmoothScroll | null> {
  const smooth = useRef<SmoothScroll | null>(null);
  const holding = useRef(held);
  // In the same commit as what covers or uncovers the page, so a link in a
  // menu that shuts as it is followed finds the page free to travel.
  useLayoutEffect(() => {
    holding.current = held;
    smooth.current?.hold(held);
  }, [held]);
  useEffect(() => {
    if (reducedMotion()) return;
    let gone = false;
    void import("../../ui/smoothScroll").then(({ startSmoothScroll }) => {
      if (gone || !scroller.current || !content.current) return;
      smooth.current = startSmoothScroll(scroller.current, content.current);
      smooth.current.hold(holding.current);
    });
    return () => {
      gone = true;
      smooth.current?.stop();
      smooth.current = null;
    };
  }, [scroller, content]);
  return smooth;
}

/** How far down the screen a part must reach before the header names it. */
const PART_LINE = 0.4;

/** The part of the landing page under the reader's eye, if any: the one crossing a line 40% down the screen. */
function useCurrentPart(scroller: RefObject<HTMLElement | null>, on: boolean): PartId | null {
  const [part, setPart] = useState<PartId | null>(null);
  useEffect(() => {
    const el = scroller.current;
    if (!on || !el) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      const line = el.clientHeight * PART_LINE;
      let now: PartId | null = null;
      // The parts arrive after the first screen, so they are looked up each time.
      for (const [id] of PAGE_PARTS) {
        const box = document.getElementById(id)?.getBoundingClientRect();
        if (box && box.top <= line && box.bottom > line) now = id;
      }
      setPart(now);
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(read);
    };
    read();
    el.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [scroller, on]);
  return part;
}

/**
 * The frame both site pages share: the bar and its menu, the footer, and a
 * page-wide drop target for project files. The wheel is eased; everything
 * else scrolls natively.
 */
export function SiteShell({
  current,
  projectCount,
  onNewProject,
  children,
}: {
  current: Extract<Route, { name: "home" | "projects" }>["name"];
  projectCount: number | null;
  onNewProject: () => void;
  children: ReactNode;
}) {
  const [dragging, setDragging] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLElement>(null);
  const bar = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const smooth = useSmoothScroll(scroller, content, menuOpen);
  // Shut at once, not on the next render: what shut it may go on to move the
  // page or open a dialog, and both need the page given back first.
  const closeMenu = (to: "button" | "page") => {
    flushSync(() => setMenuOpen(false));
    if (to === "button") menuButton.current?.focus();
  };
  // The page scrolls inside this frame, not the window: it takes the focus when
  // nothing else has it, so the arrow keys, Space and Page Down scroll it from
  // the start, without a click in the page first.
  useEffect(() => {
    if (document.activeElement === document.body) scroller.current?.focus({ preventScroll: true });
  }, []);
  const home = current === "home";
  const part = useCurrentPart(scroller, home);

  // A link to a part of this page travels there; the address keeps the part, to share or come back to.
  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const link = e.target instanceof Element ? e.target.closest("a") : null;
    // Any link followed from under an open menu shuts it first, and frees the page to travel.
    if (link && menuOpen) closeMenu("page");
    const id = link?.getAttribute("href")?.match(/^#(?!\/)(.+)/)?.[1];
    const target = id ? document.getElementById(id) : null;
    // A part still to be drawn is gone to once it is (Tour.tsx).
    if (!target?.checkVisibility()) return;
    e.preventDefault();
    history.pushState(null, "", `#${id}`);
    // The keyboard carries on from the part, as it would after following the link natively.
    const arrive = () => target.focus({ preventScroll: true });
    // A link followed from the keyboard (a click with no pointer) is there at once.
    if (smooth.current && e.detail > 0) smooth.current.scrollTo(target, arrive);
    else {
      target.scrollIntoView();
      arrive();
    }
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a file drop target; "Import project file" is the accessible route to the same action
    // biome-ignore lint/a11y/useKeyWithClickEvents: the click is a link's own, caught here to ease the scroll; the link answers the keyboard
    <div
      ref={scroller}
      // The bar stays over the page: keep focused and linked-to targets clear of it.
      data-scroller=""
      tabIndex={-1}
      className={cx(
        "relative h-full scroll-pt-[calc(var(--site-bar)+8px)] outline-none",
        // Under an open menu the page cannot be scrolled, and keeps its scrollbar's room so nothing shifts.
        menuOpen ? "overflow-y-hidden [scrollbar-gutter:stable]" : "overflow-y-auto",
      )}
      onClick={onClick}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        // Only when the pointer leaves the window, not when it crosses into a child.
        if (!e.relatedTarget) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const file = e.dataTransfer.files[0];
        if (file) void importFile(file);
      }}
    >
      <div ref={content} className="flex min-h-full flex-col">
        {/* The first stop for the keyboard: past the bar's links, straight to the page.
            It keeps to the window's top, so it is in sight wherever the page has been read to. */}
        <div className="sticky top-0 z-30 h-0">
          <button
            type="button"
            inert={menuOpen}
            onClick={() => main.current?.focus()}
            // Like the bar's controls it sits inside the page's scroll padding and gives it back,
            // so reaching it does not move the page.
            className={siteButton(
              "soft",
              cx(SKIP_LINK, "absolute scroll-mt-[calc(-1*var(--site-bar)-8px)]"),
              "sm",
            )}
          >
            Skip to content
          </button>
        </div>
        <SiteBar
          ref={bar}
          home={href({ name: "home" })}
          parts={home ? <BarParts here={part} /> : null}
        >
          {/* On a phone the theme is in the menu, where there is one. */}
          <ThemeToggle className={cx(home && "max-md:hidden")} />
          {home ? (
            <>
              {projectCount ? (
                <a href={href({ name: "projects" })} className={cx(BAR_TEXT, "max-md:hidden")}>
                  Projects
                </a>
              ) : null}
              {/* The menu carries the action at its foot, so the bar's steps aside for it.
                  It sits closer to the bar's edge than the padding: as far from it as from the top and the bottom. */}
              <button
                type="button"
                onClick={onNewProject}
                className={siteButton(
                  "solid",
                  // The narrowest phones still hold the name, the action and the menu button.
                  cx("max-[359px]:px-2.5 md:-mr-[7px] md:ml-2", menuOpen && "invisible"),
                  "sm",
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
                onClick={() => setMenuOpen((open) => !open)}
                className="menu-button relative -mr-[9px] ml-1.5 size-11 shrink-0 rounded-xl bg-hover text-ink transition-[background-color,scale] duration-(--dur-press) ease-(--ease-enter) hover:bg-press active:scale-[0.97] md:hidden"
              >
                <span />
                <span />
              </button>
            </>
          ) : null}
        </SiteBar>
        {home ? (
          <SiteMenu
            open={menuOpen}
            part={part}
            projectCount={projectCount}
            bar={bar}
            onClose={closeMenu}
            onNewProject={onNewProject}
          />
        ) : null}
        {/* The page behind an open menu is out of the keyboard's and a screen reader's reach. */}
        <main ref={main} tabIndex={-1} inert={menuOpen} className="flex-1 outline-none">
          {children}
        </main>
        <SiteFooter inert={menuOpen} onNewProject={onNewProject} />
      </div>
      {dragging ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-3 z-30 flex items-center justify-center rounded-dialog border-2 border-dashed border-accent bg-scrim animate-fade"
        >
          <p className="rounded-[10px] bg-surface-1 px-5 py-2.5 text-[14px] font-medium shadow-float">
            Drop the project file to import it
          </p>
        </div>
      ) : null}
    </div>
  );
}
