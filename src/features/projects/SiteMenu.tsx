import { ArrowUpRight } from "lucide-react";
import { type RefObject, useEffect, useRef } from "react";
import { REPO_URL } from "../../brand";
import { href } from "../../state/router";
import { cx } from "../../ui/primitives";
import { ThemeToggle } from "../../ui/ThemeToggle";
import { Cicada } from "../../ui/Wordmark";
import { BAR_BLOCK, BAR_LABEL, MENU_ID, PAGE_PARTS, type PartId } from "./site";

/** The width from which the bar shows the page's parts itself: Tailwind's `md`. */
const BAR_HAS_PARTS = "(min-width: 48rem)";

const MENU_TEXT = cx(
  BAR_LABEL,
  BAR_BLOCK.sheet,
  "flex h-11 items-center gap-1.5 px-2 [&_svg]:size-3.5",
);

/** What the keyboard can stop on inside an element, in order. */
function stops(el: HTMLElement | null): HTMLElement[] {
  return [...(el?.querySelectorAll<HTMLElement>("a[href], button:not([disabled])") ?? [])].filter(
    (stop) => stop.getClientRects().length > 0 && getComputedStyle(stop).visibility === "visible",
  );
}

/**
 * What an open menu asks of the keyboard and the window: focus goes into the
 * menu and stays in the bar that holds it, Escape shuts it and hands focus
 * back, and a window wide enough for the bar's own links shuts it too.
 */
function useMenuHeld(
  open: boolean,
  menu: RefObject<HTMLElement | null>,
  bar: RefObject<HTMLElement | null>,
  onClose: (to: "button" | "page") => void,
) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    stops(menu.current)[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close.current("button");
      }
      if (e.key !== "Tab") return;
      const ring = stops(bar.current);
      const [first, last] = [ring[0], ring.at(-1)];
      const from = document.activeElement;
      // Past either end, or from anywhere else, the keyboard comes round again.
      if (from === (e.shiftKey ? first : last) || !ring.some((stop) => stop === from)) {
        e.preventDefault();
        (e.shiftKey ? last : first)?.focus();
      }
    };
    const wide = matchMedia(BAR_HAS_PARTS);
    const onWide = () => close.current("page");
    document.addEventListener("keydown", onKey);
    wide.addEventListener("change", onWide);
    return () => {
      document.removeEventListener("keydown", onKey);
      wide.removeEventListener("change", onWide);
    };
  }, [open, menu, bar]);
}

/**
 * The menu of a window too narrow for the bar's links: a sheet of the field's
 * blue that grows out of the menu button, which turns into its close control
 * where it stands. The bar's mark and that button stay on it, in its ink. The
 * page's parts in the headline's own italic; the saved projects, the source
 * and the theme at its foot; the one action across the bottom.
 */
export function SiteMenu({
  open,
  part,
  projectCount,
  bar,
  onClose,
  onNewProject,
}: {
  open: boolean;
  part: PartId | null;
  projectCount: number | null;
  /** The bar that holds the menu: the keyboard goes round both. */
  bar: RefObject<HTMLElement | null>;
  /** Shuts the menu, handing focus back to its button or leaving it to the page. */
  onClose: (to: "button" | "page") => void;
  onNewProject: () => void;
}) {
  const menu = useRef<HTMLDivElement>(null);
  useMenuHeld(open, menu, bar, onClose);
  return (
    <>
      {/* Behind the sheet the page gives way to its own colour: a quiet frame, 12px wide. */}
      <div aria-hidden="true" className="menu-back fixed inset-0 bg-bg md:hidden" />
      <div
        ref={menu}
        id={MENU_ID}
        role="dialog"
        aria-label="Menu"
        data-open={open ? "" : undefined}
        inert={!open}
        className="site-menu pointer-events-auto absolute inset-x-3 top-3 h-[calc(100dvh-24px)] overflow-hidden rounded-xl bg-field text-on-field md:hidden"
      >
        {/* The big cicada of the page's foot, at rest on the sheet's own foot. */}
        <Cicada
          hatch
          className="absolute! bottom-[136px] left-[18%] w-[118%] text-on-field/[0.13] [@media(max-height:620px)]:hidden!"
        />
        {/* Under the bar's mark and button, which stand on the sheet's first 68px. */}
        <div className="absolute inset-x-0 top-[68px] bottom-0 flex flex-col overflow-y-auto overscroll-contain px-3 pb-3">
          <nav aria-label="Main" className="pt-[clamp(0px,2.6dvh,28px)]">
            <ol className="short:grid short:grid-cols-2">
              {PAGE_PARTS.map(([id, label]) => (
                <li key={id} className="menu-step">
                  <a
                    href={`#${id}`}
                    aria-current={part === id ? "location" : undefined}
                    className={cx(
                      BAR_BLOCK.sheet,
                      "group flex min-h-11 items-center gap-3.5 px-2 py-[clamp(0px,0.5dvh,5px)]",
                    )}
                  >
                    <span className="font-display text-[clamp(34px,7.6dvh,62px)] italic leading-[1.06] tracking-[-0.025em]">
                      {label}
                    </span>
                    {/* The part being read wears the brand's pixel. */}
                    <span
                      aria-hidden="true"
                      className="mt-[0.5em] hidden size-2.5 bg-current group-aria-[current]:block"
                    />
                  </a>
                </li>
              ))}
            </ol>
          </nav>
          <div className="menu-step menu-foot mt-auto flex items-center gap-2 pt-6">
            {projectCount ? (
              <a href={href({ name: "projects" })} className={MENU_TEXT}>
                Projects
              </a>
            ) : null}
            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              aria-label="Source on GitHub"
              className={MENU_TEXT}
            >
              GitHub
              <ArrowUpRight />
            </a>
            <ThemeToggle className="ml-auto size-11! rounded-md! bg-on-field/10! text-on-field! enabled:hover:bg-on-field/20!" />
          </div>
          <button
            type="button"
            onClick={() => {
              onClose("button");
              onNewProject();
            }}
            className={cx(
              BAR_LABEL,
              "menu-step menu-action mt-3 flex h-12 w-full shrink-0 select-none items-center justify-center rounded-md bg-on-field text-sheet active:scale-[0.97]",
            )}
          >
            New project
          </button>
        </div>
      </div>
    </>
  );
}
