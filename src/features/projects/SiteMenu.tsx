import { ArrowUpRight } from "lucide-react";
import { type RefObject, useEffect, useRef } from "react";
import { REPO_URL } from "../../brand";
import { href } from "../../state/router";
import { ThemeToggle } from "../../ui/ThemeToggle";
import { MENU_ID, PAGE_PARTS, type PartId, siteButton } from "./site";

/** The width from which the bar shows the page's parts itself: Tailwind's `md`. */
const BAR_HAS_PARTS = "(min-width: 48rem)";

const MENU_TEXT =
  "flex h-11 items-center gap-1.5 whitespace-nowrap rounded-md text-[15px] font-medium text-ink-muted transition-colors duration-(--dur-press) hover:text-ink [&_svg]:size-4";

/** What the keyboard can stop on inside an element, in order. */
function stops(el: HTMLElement | null): HTMLElement[] {
  return [...(el?.querySelectorAll<HTMLElement>("a[href], button:not([disabled])") ?? [])].filter(
    (stop) => stop.getClientRects().length > 0 && getComputedStyle(stop).visibility === "visible",
  );
}

/**
 * What an open menu asks of the keyboard and the window: focus goes into the
 * menu and stays between it and the bar above it, Escape shuts it and hands
 * focus back, and a window wide enough for the bar's own links shuts it too.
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
      const ring = [...stops(bar.current), ...stops(menu.current)];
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
 * The menu of a window too narrow for the bar's links: it covers the screen
 * under the bar, whose menu button turns into its close control. The page's
 * parts in the headline's own italic, numbered; the theme, the saved projects
 * and the source at its foot; the one action across the bottom.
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
  /** The bar above the menu: the keyboard goes round both. */
  bar: RefObject<HTMLElement | null>;
  /** Shuts the menu, handing focus back to its button or leaving it to the page. */
  onClose: (to: "button" | "page") => void;
  onNewProject: () => void;
}) {
  const menu = useRef<HTMLDivElement>(null);
  useMenuHeld(open, menu, bar, onClose);
  return (
    <div
      ref={menu}
      id={MENU_ID}
      role="dialog"
      aria-label="Menu"
      data-open={open ? "" : undefined}
      inert={!open}
      className="site-menu fixed inset-0 z-[15] flex flex-col overflow-y-auto overscroll-contain bg-bg px-6 pt-[calc(var(--site-bar)+16px)] pb-[max(20px,env(safe-area-inset-bottom))] md:hidden"
    >
      <nav aria-label="Main">
        <ol>
          {PAGE_PARTS.map(([id, label], i) => (
            <li key={id} className="menu-step border-b border-line">
              <a
                href={`#${id}`}
                aria-current={part === id ? "location" : undefined}
                className="group flex items-baseline gap-4 rounded-md py-[clamp(8px,1.9vh,16px)]"
              >
                {/* The list says the order already. */}
                <span aria-hidden="true" className="w-6 font-mono text-[12px] text-ink-faint">
                  0{i + 1}
                </span>
                <span className="font-display text-[clamp(34px,7.4vh,60px)] italic leading-[1.1] tracking-[-0.025em]">
                  {label}
                </span>
                {/* The part being read wears the brand's pixel. */}
                <span
                  aria-hidden="true"
                  className="ml-auto hidden size-2.5 self-center bg-field group-aria-[current]:block"
                />
              </a>
            </li>
          ))}
        </ol>
      </nav>
      <div className="menu-step menu-foot mt-auto flex items-center gap-4 pt-8">
        {projectCount ? (
          <a href={href({ name: "projects" })} className={MENU_TEXT}>
            Projects
          </a>
        ) : null}
        {/* Short enough to share its line with the projects on the narrowest phone. */}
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
        <ThemeToggle className="ml-auto size-11! rounded-xl! bg-hover" />
      </div>
      <button
        type="button"
        onClick={() => {
          onClose("button");
          onNewProject();
        }}
        className={siteButton("solid", "menu-step menu-action mt-3 w-full shrink-0")}
      >
        New project
      </button>
    </div>
  );
}
