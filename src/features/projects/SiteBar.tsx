import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { APP_NAME } from "../../brand";
import { href } from "../../state/router";
import { reducedMotion } from "../../ui/motion";
import { cx } from "../../ui/primitives";
import { ThemeToggle } from "../../ui/ThemeToggle";
import { Wordmark } from "../../ui/Wordmark";
import { MENU_ID, PAGE_PARTS, type PartId, siteButton } from "./site";

/** Everything in the bar that is not its one action is text. */
const BAR_TEXT =
  "flex h-8 items-center rounded-md px-3 text-[14px] font-medium text-ink-muted transition-colors duration-(--dur-press) ease-(--ease-enter) hover:text-ink";

/** How far the page travels down before the bar leaves, and back up before it returns, in pixels. */
const LEAVE_AFTER = 56;
const RETURN_AFTER = 16;
/** This close to the page's top the bar never leaves. */
const NEAR_TOP = 120;

/**
 * Whether the bar has left the page. It goes as the page is read downwards
 * and comes back as soon as the page turns upwards. It never leaves while it is
 * in use (the pointer on it, the keyboard in it), near the page's top, on a
 * jump (the End key, a page opened at one of its parts), or with reduced motion.
 */
function useAway(
  scroller: RefObject<HTMLElement | null>,
  bar: RefObject<HTMLElement | null>,
): boolean {
  const [away, setAway] = useState(false);
  useEffect(() => {
    const page = scroller.current;
    const el = bar.current;
    if (!page || !el || reducedMotion()) return;
    let last = page.scrollTop;
    // How far the page has travelled without turning round.
    let run = 0;
    const onScroll = () => {
      const step = page.scrollTop - last;
      last = page.scrollTop;
      const jump = Math.abs(step) > page.clientHeight;
      run = jump ? 0 : Math.sign(step) === Math.sign(run) ? run + step : step;
      if (jump || last < NEAR_TOP || run < -RETURN_AFTER) setAway(false);
      else if (run > LEAVE_AFTER && !el.matches(":hover, :focus-within")) setAway(true);
    };
    const back = () => setAway(false);
    page.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("focusin", back);
    return () => {
      page.removeEventListener("scroll", onScroll);
      el.removeEventListener("focusin", back);
    };
  }, [scroller, bar]);
  return away;
}

/**
 * The bar that floats over both site pages: one solid capsule on the page's
 * grid, the same object wherever the page is. The mark and name, the page's
 * parts as a group of their own, then the theme, the saved projects and the one
 * action. Where the parts do not fit, a menu button stands for them.
 */
export function SiteBar({
  current,
  part,
  projectCount,
  scroller,
  bar,
  menuOpen,
  menuButton,
  onMenu,
  onNewProject,
}: {
  current: "home" | "projects";
  part: PartId | null;
  projectCount: number | null;
  scroller: RefObject<HTMLElement | null>;
  bar: RefObject<HTMLElement | null>;
  menuOpen: boolean;
  menuButton: RefObject<HTMLButtonElement | null>;
  onMenu: () => void;
  onNewProject: () => void;
}) {
  const away = useAway(scroller, bar);
  const home = current === "home";
  return (
    <header
      ref={bar}
      data-away={away ? "" : undefined}
      // The page's scroll padding keeps targets clear of this bar. The bar's own
      // controls sit inside that padding, so they give it back: focusing one
      // (a dialog handing focus back, or Tab) must not scroll the page.
      className="site-bar pointer-events-none sticky top-0 z-20 h-(--site-bar) shrink-0 [&_:is(a,button)]:scroll-mt-[calc(-1*var(--site-bar)-8px)]"
    >
      <div className="mx-auto max-w-[1240px] px-6 pt-2 max-md:px-2">
        {/* Three columns once the parts fit, so they sit at the page's centre whatever flanks them; before that, the two ends.
            Its last control sits closer to the edge than its padding, as far from it as from the top and the bottom. */}
        <div
          className={cx(
            // Gone, it lets the pointer through to the page under it.
            away ? "pointer-events-none" : "pointer-events-auto",
            "flex h-14 items-center justify-between gap-4 rounded-2xl border border-line bg-surface-1 px-4 shadow-(--shadow-bar) max-md:h-[52px] max-md:gap-2 max-md:px-3 md:grid md:grid-cols-[1fr_auto_1fr]",
          )}
        >
          <a
            href={href({ name: "home" })}
            aria-label={`${APP_NAME}, home`}
            className="flex h-8 items-center justify-self-start rounded-md"
          >
            <Wordmark compact flap />
          </a>
          {home ? <BarNav here={part} /> : null}
          <div className="flex items-center justify-self-end md:col-start-3">
            {/* On a phone the theme is in the menu, where there is one. */}
            <ThemeToggle className={cx(home && "max-md:hidden")} />
            {home ? (
              <>
                {projectCount ? (
                  <a href={href({ name: "projects" })} className={cx(BAR_TEXT, "max-md:hidden")}>
                    Projects
                  </a>
                ) : null}
                {/* The menu carries the action at its foot, so the bar's steps aside for it. */}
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
                  onClick={onMenu}
                  className="menu-button relative -mr-[9px] ml-1.5 size-11 shrink-0 rounded-xl bg-hover text-ink transition-[background-color,scale] duration-(--dur-press) ease-(--ease-enter) hover:bg-press active:scale-[0.97] md:hidden"
                >
                  <span />
                  <span />
                </button>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </header>
  );
}

/**
 * The page's parts, in a group of their own. A soft highlight slides to the
 * link under the pointer or the keyboard, and rests on the part being read.
 * A window too narrow for them leaves them to the menu.
 */
function BarNav({ here }: { here: PartId | null }) {
  const nav = useRef<HTMLElement>(null);
  const [over, setOver] = useState<PartId | null>(null);
  const lit = over ?? here;
  // The highlight is as wide as the group and cut down to one link, so moving
  // it writes no layout. It slides between links, and fades where it stands.
  const [mark, setMark] = useState({ left: 0, right: 0, on: false, slide: false });
  useLayoutEffect(() => {
    const el = nav.current;
    if (!el) return;
    const place = () => {
      const link = lit ? el.querySelector<HTMLElement>(`[data-key="${lit}"]`) : null;
      // Hidden with the rest on a narrow window, a link has no box to mark.
      setMark((old) =>
        link?.offsetWidth
          ? {
              left: link.offsetLeft,
              right: el.offsetWidth - link.offsetLeft - link.offsetWidth,
              on: true,
              // Coming from nowhere it appears in place; it only travels from a link.
              slide: old.on,
            }
          : { ...old, on: false },
      );
    };
    place();
    const resized = new ResizeObserver(place);
    resized.observe(el);
    return () => resized.disconnect();
  }, [lit]);
  const light = (target: EventTarget) => {
    const key = target instanceof HTMLElement ? target.dataset.key : undefined;
    setOver(PAGE_PARTS.find(([id]) => id === key)?.[0] ?? null);
  };
  return (
    <nav
      ref={nav}
      aria-label="Main"
      // A touch leaves no pointer behind to take the highlight away again.
      onPointerOver={(e) => e.pointerType === "mouse" && light(e.target)}
      onPointerLeave={() => setOver(null)}
      onFocus={(e) => light(e.target)}
      onBlur={() => setOver(null)}
      className="relative flex items-center rounded-[10px] bg-hover p-1 max-md:hidden"
    >
      <span
        aria-hidden="true"
        className={cx(
          "absolute inset-0 bg-press duration-(--dur-short) ease-(--ease-out)",
          mark.slide ? "transition-[clip-path,opacity]" : "transition-opacity",
        )}
        style={{
          clipPath: `inset(4px ${mark.right}px 4px ${mark.left}px round 6px)`,
          opacity: mark.on ? 1 : 0,
        }}
      />
      {PAGE_PARTS.map(([id, label]) => (
        <a
          key={id}
          href={`#${id}`}
          data-key={id}
          aria-current={here === id ? "location" : undefined}
          className={cx(BAR_TEXT, "relative aria-[current]:text-ink")}
        >
          {label}
        </a>
      ))}
    </nav>
  );
}
