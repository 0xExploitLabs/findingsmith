import {
  type MouseEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { APP_NAME, ORG_EMAIL, ORG_LINKS, ORG_NAME, ORG_URL, REPO_URL } from "../../brand";
import { href, type Route } from "../../state/router";
import { reducedMotion } from "../../ui/motion";
import { cx } from "../../ui/primitives";
import type { SmoothScroll } from "../../ui/smoothScroll";
import { ThemeToggle } from "../../ui/ThemeToggle";
import { Cicada, Wordmark } from "../../ui/Wordmark";
import { importFile } from "./shared";

/**
 * The buttons of the two site pages: "solid" is the one main action, in the
 * accent so it cannot be missed in either theme; "soft" sits beside it;
 * "field" stands on the sky blue field. "sm" is the size the header uses.
 */
export function siteButton(
  kind: "solid" | "soft" | "field",
  className?: string,
  size: "md" | "sm" = "md",
): string {
  return cx(
    "inline-flex select-none items-center justify-center whitespace-nowrap font-medium transition-[scale,background-color,border-color] duration-(--dur-press) ease-(--ease-enter) active:scale-[0.97] [&_svg]:shrink-0",
    size === "md"
      ? "h-11 gap-2 rounded-[10px] px-5 text-[14.5px] [&_svg]:size-4"
      : "h-9 gap-1.5 rounded-lg px-3.5 text-[13.5px] [&_svg]:size-3.5",
    kind === "solid" && "bg-accent text-ink-inverse hover:bg-accent-deep",
    kind === "soft" &&
      "border border-line-strong bg-surface-2 text-ink hover:border-line-hover hover:bg-surface-3",
    kind === "field" && "bg-on-field text-sheet",
    className,
  );
}

/** The parts of the landing page the header links to, by the id of their section. */
export const PAGE_PARTS = [
  ["features", "Features"],
  ["library", "Library"],
  ["report", "Report"],
  ["faq", "FAQ"],
] as const;

type PartId = (typeof PAGE_PARTS)[number][0];

/**
 * Eases the wheel on a site page, once the code for it has loaded. With
 * reduced motion, or if it never loads, the page scrolls natively.
 */
function useSmoothScroll(
  scroller: RefObject<HTMLElement | null>,
  content: RefObject<HTMLElement | null>,
): RefObject<SmoothScroll | null> {
  const smooth = useRef<SmoothScroll | null>(null);
  useEffect(() => {
    if (reducedMotion()) return;
    let gone = false;
    void import("../../ui/smoothScroll").then(({ startSmoothScroll }) => {
      if (gone || !scroller.current || !content.current) return;
      smooth.current = startSmoothScroll(scroller.current, content.current);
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

/** Whether the page has left its top, which is when the header lifts off it. */
function useScrolled(scroller: RefObject<HTMLElement | null>): boolean {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const read = () => setScrolled(el.scrollTop > 8);
    read();
    el.addEventListener("scroll", read, { passive: true });
    return () => el.removeEventListener("scroll", read);
  }, [scroller]);
  return scrolled;
}

/**
 * The frame both site pages share: the floating header, the footer, and a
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
  const smooth = useSmoothScroll(scroller, content);
  // The page scrolls inside this frame, not the window: it takes the focus when
  // nothing else has it, so the arrow keys, Space and Page Down scroll it from
  // the start, without a click in the page first.
  useEffect(() => {
    if (document.activeElement === document.body) scroller.current?.focus({ preventScroll: true });
  }, []);
  const part = useCurrentPart(scroller, current === "home");
  const scrolled = useScrolled(scroller);

  // A link to a part of this page travels there; the address keeps the part, to share or come back to.
  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const link = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
    const id = link?.getAttribute("href")?.slice(1);
    const target = id && !id.startsWith("/") ? document.getElementById(id) : null;
    if (!target) return;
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
      // The header floats over the page: keep focused and linked-to targets clear of it.
      data-scroller=""
      tabIndex={-1}
      className="relative h-full scroll-pt-[72px] overflow-y-auto outline-none"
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
        {/* The first stop for the keyboard: past the header's links, straight to the page. */}
        <button
          type="button"
          onClick={() => main.current?.focus()}
          className={siteButton(
            "soft",
            // Out of sight above the window until the keyboard reaches it, then over the mark, on the page's left edge.
            "absolute top-3 left-[max(1.5rem,calc(50%-596px))] z-30 -translate-y-24 shadow-float focus-visible:translate-y-0 max-sm:left-4",
            "sm",
          )}
        >
          Skip to content
        </button>
        <SiteHeader
          current={current}
          part={part}
          scrolled={scrolled}
          projectCount={projectCount}
          onNewProject={onNewProject}
        />
        <main ref={main} tabIndex={-1} className="flex-1 outline-none">
          {children}
        </main>
        <SiteFooter onNewProject={onNewProject} />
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

const BAR_LINK =
  "flex h-8 items-center rounded-md px-3 text-[14px] font-medium text-ink-muted transition-colors duration-(--dur-press) ease-(--ease-enter) hover:text-ink aria-[current]:text-ink";

/** A link's padding at each side, in pixels: the line under it is as wide as its word. */
const LINK_INSET = 12;

/** The bar's one action, the visitor's next step: back to their projects, or a first one. */
const BAR_ACTION = siteButton("solid", undefined, "sm");

/**
 * A plain bar across the top, in the page's own colour and on the page's own
 * grid: the mark and name, the page's parts in the middle, then the theme and
 * the one action. It has no edge of its own until the page scrolls under it.
 */
function SiteHeader({
  current,
  part,
  scrolled,
  projectCount,
  onNewProject,
}: {
  current: "home" | "projects";
  part: PartId | null;
  scrolled: boolean;
  projectCount: number | null;
  onNewProject: () => void;
}) {
  return (
    <header
      data-scrolled={scrolled ? "" : undefined}
      // The page's scroll padding keeps targets clear of this bar. The bar's own
      // controls sit inside that padding, so they give it back: focusing one
      // (a dialog handing focus back, or Tab) must not scroll the page.
      className="site-bar sticky top-0 z-20 box-content h-[60px] shrink-0 border-b border-transparent bg-bg transition-[border-color] duration-(--dur-dialog) ease-(--ease-enter) data-[scrolled]:border-line [&_:is(a,button)]:scroll-mt-[-72px]"
    >
      {/* Three columns once the parts fit, so they sit at the page's centre whatever flanks them; before that, the two ends. */}
      <div className="mx-auto flex h-full max-w-[1240px] items-center justify-between gap-6 px-6 max-sm:px-4 md:grid md:grid-cols-[1fr_auto_1fr]">
        <a
          href={href({ name: "home" })}
          aria-label={`${APP_NAME}, home`}
          className="flex h-8 items-center justify-self-start rounded-md"
        >
          <Wordmark compact flap />
        </a>
        {current === "home" ? (
          <BarNav here={part}>
            {PAGE_PARTS.map(([id, label]) => (
              <a
                key={id}
                href={`#${id}`}
                data-key={id}
                aria-current={part === id ? "location" : undefined}
                className={BAR_LINK}
              >
                {label}
              </a>
            ))}
          </BarNav>
        ) : null}
        <div className="flex items-center gap-2 justify-self-end md:col-start-3">
          <ThemeToggle />
          {/* The projects page has its own "New project" beside its title. */}
          {current !== "home" ? null : projectCount ? (
            <a href={href({ name: "projects" })} className={BAR_ACTION}>
              Open projects
            </a>
          ) : (
            <button type="button" onClick={onNewProject} className={BAR_ACTION}>
              New project
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

/**
 * The page's parts, with one short line on the bar's lower edge under the part
 * being read. A window too narrow for them leaves them out: the page is one scroll.
 */
function BarNav({ here, children }: { here: PartId | null; children: ReactNode }) {
  const nav = useRef<HTMLElement>(null);
  // The line is as wide as the links and cut down to the current one, so
  // moving it writes no layout. It fades where it stands when nothing is current.
  const [mark, setMark] = useState({ left: 0, right: 0, on: false });
  useLayoutEffect(() => {
    const el = nav.current;
    if (!el) return;
    const place = () => {
      const link = here ? el.querySelector<HTMLElement>(`[data-key="${here}"]`) : null;
      // Hidden with the rest on a narrow window, a link has no box to mark.
      setMark((old) =>
        link?.offsetWidth
          ? {
              left: link.offsetLeft + LINK_INSET,
              right: el.offsetWidth - link.offsetLeft - link.offsetWidth + LINK_INSET,
              on: true,
            }
          : { ...old, on: false },
      );
    };
    place();
    const resized = new ResizeObserver(place);
    resized.observe(el);
    return () => resized.disconnect();
  }, [here]);
  return (
    <nav
      ref={nav}
      aria-label="Main"
      className="relative flex items-center self-stretch max-md:hidden"
    >
      {children}
      <span
        aria-hidden="true"
        className="absolute inset-x-0 -bottom-px h-0.5 bg-accent transition-[clip-path,opacity] duration-(--dur-dialog) ease-(--ease-enter)"
        style={{
          clipPath: `inset(0 ${mark.right}px 0 ${mark.left}px)`,
          opacity: mark.on ? 1 : 0,
        }}
      />
    </nav>
  );
}

const FOOT_LINK =
  "rounded-sm text-ink underline decoration-transparent underline-offset-4 transition-[text-decoration-color] duration-(--dur-press) hover:decoration-current";

function SiteFooter({ onNewProject }: { onNewProject: () => void }) {
  return (
    // data-live: the big cicada at its foot rests its wings slowly.
    <footer data-live="" className="site-footer shrink-0 overflow-hidden pt-20 sm:pt-28">
      <div className="mx-auto max-w-[1240px] px-6">
        <div className="grid gap-x-16 gap-y-12 md:grid-cols-[minmax(0,1fr)_auto_auto]">
          <div>
            <p className="font-display text-[64px] italic leading-[0.9] tracking-[-0.02em] sm:text-[88px]">
              {APP_NAME}
            </p>
            <a
              href={ORG_URL}
              target="_blank"
              rel="noreferrer"
              className="group/org mt-4 inline-flex items-center gap-2.5 rounded-md text-[15px] text-ink-muted transition-colors duration-(--dur-press) hover:text-ink"
            >
              <Cicada flap="greet" className="h-[15px] text-ink" />
              <span>
                by{" "}
                <span className="font-medium text-ink [font-feature-settings:'zero']">
                  {ORG_NAME}
                </span>
              </span>
            </a>
            <p className="mt-5 max-w-[40ch] text-[14.5px] leading-relaxed text-ink-muted">
              Pentest reports, written like notes. Everything is stored in this browser’s IndexedDB
              and never leaves this device.
            </p>
            <ul
              aria-label={`${ORG_NAME} elsewhere`}
              className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[14.5px]"
            >
              {ORG_LINKS.map(({ label, url }) => (
                <li key={label}>
                  <a href={url} target="_blank" rel="noreferrer" className={FOOT_LINK}>
                    {label}
                  </a>
                </li>
              ))}
              <li>
                <a href={`mailto:${ORG_EMAIL}`} className={FOOT_LINK}>
                  {ORG_EMAIL}
                </a>
              </li>
            </ul>
          </div>
          <nav aria-label="Footer" className="contents">
            <div>
              <h2 className="text-[13px] text-ink-faint">Product</h2>
              <ul className="mt-3 space-y-2 text-[14.5px]">
                <li>
                  <a href={href({ name: "home" })} className={FOOT_LINK}>
                    Overview
                  </a>
                </li>
                <li>
                  <a href={href({ name: "projects" })} className={FOOT_LINK}>
                    Projects
                  </a>
                </li>
                <li>
                  <button type="button" onClick={onNewProject} className={FOOT_LINK}>
                    New project
                  </button>
                </li>
                <li>
                  <a href={REPO_URL} target="_blank" rel="noreferrer" className={FOOT_LINK}>
                    Source on GitHub
                  </a>
                </li>
              </ul>
            </div>
            <div>
              <h2 className="text-[13px] text-ink-faint">Made by</h2>
              <ul className="mt-3 space-y-2 text-[14.5px]">
                <li>
                  <a href={ORG_URL} target="_blank" rel="noreferrer" className={FOOT_LINK}>
                    <span className="[font-feature-settings:'zero']">{ORG_NAME}</span>
                  </a>
                </li>
                <li className="text-ink-muted">No account, no server</li>
                <li className="text-ink-muted">MIT or Apache-2.0</li>
              </ul>
            </div>
          </nav>
        </div>
      </div>
      <Cicada
        hatch
        flap="idle"
        className="footer-cicada mx-auto mt-14 block! w-[min(1100px,92%)] translate-y-[18%] text-field sm:mt-20"
      />
    </footer>
  );
}
