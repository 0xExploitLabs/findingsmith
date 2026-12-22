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
import { APP_NAME, ORG_EMAIL, ORG_LINKS, ORG_NAME, ORG_URL, REPO_URL } from "../../brand";
import { href, type Route } from "../../state/router";
import { reducedMotion } from "../../ui/motion";
import { cx } from "../../ui/primitives";
import type { SmoothScroll } from "../../ui/smoothScroll";
import { Cicada } from "../../ui/Wordmark";
import { SiteBar } from "./SiteBar";
import { SiteMenu } from "./SiteMenu";
import { importFile } from "./shared";
import { PAGE_PARTS, type PartId, siteButton } from "./site";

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
 * The frame both site pages share: the floating bar, its menu, the footer, and a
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
  const part = useCurrentPart(scroller, current === "home");

  // A link to a part of this page travels there; the address keeps the part, to share or come back to.
  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const link = e.target instanceof Element ? e.target.closest("a") : null;
    // Any link followed from under an open menu shuts it first, and frees the page to travel.
    if (link && menuOpen) closeMenu("page");
    const id = link?.getAttribute("href")?.match(/^#(?!\/)(.+)/)?.[1];
    const target = id ? document.getElementById(id) : null;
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
      className={cx(
        "relative h-full scroll-pt-[calc(var(--site-bar)+8px)] outline-none [--site-bar:68px] md:[--site-bar:72px]",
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
            className={siteButton(
              "soft",
              // Unseen where it stands, over the mark in the bar, until the keyboard reaches it. Like the
              // bar's controls it sits inside the page's scroll padding and gives it back, so reaching it
              // does not move the page.
              "pointer-events-none absolute top-[18px] left-[max(2.25rem,calc(50%-584px))] scroll-mt-[calc(-1*var(--site-bar)-8px)] opacity-0 shadow-float focus-visible:pointer-events-auto focus-visible:opacity-100 max-md:top-4 max-md:left-4",
              "sm",
            )}
          >
            Skip to content
          </button>
        </div>
        <SiteBar
          current={current}
          part={part}
          projectCount={projectCount}
          scroller={scroller}
          bar={bar}
          menuOpen={menuOpen}
          menuButton={menuButton}
          onMenu={() => setMenuOpen((open) => !open)}
          onNewProject={onNewProject}
        />
        {current === "home" ? (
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

const FOOT_LINK =
  "rounded-sm text-ink underline decoration-transparent underline-offset-4 transition-[text-decoration-color] duration-(--dur-press) hover:decoration-current";

function SiteFooter({ inert, onNewProject }: { inert: boolean; onNewProject: () => void }) {
  return (
    // data-live: the big cicada at its foot rests its wings slowly.
    <footer
      data-live=""
      inert={inert}
      className="site-footer shrink-0 overflow-hidden pt-20 sm:pt-28"
    >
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
