import { type ReactNode, type Ref, useLayoutEffect, useRef, useState } from "react";
import { APP_NAME } from "../../brand";
import { cx } from "../../ui/primitives";
import { Cicada } from "../../ui/Wordmark";
import { PAGE_PARTS, type PartId } from "./site";

/** Everything in the bar that is not its one action is text. */
export const BAR_TEXT =
  "flex h-8 items-center rounded-md px-3 text-[14px] font-medium text-ink-muted transition-colors duration-(--dur-press) ease-(--ease-enter) hover:text-ink";

/**
 * The bar that floats over every page of the site: one solid box on the page's
 * grid, always in the same place, with the page showing all round it. The mark
 * and name, the landing page's parts as a group of their own, then `children`,
 * what the page can do.
 */
export function SiteBar({
  ref,
  home,
  parts,
  children,
}: {
  ref?: Ref<HTMLElement>;
  /** Where the mark leads. */
  home: string;
  parts?: ReactNode;
  children: ReactNode;
}) {
  return (
    <header
      ref={ref}
      // The page's scroll padding keeps targets clear of this bar. The bar's own
      // controls sit inside that padding, so they give it back: focusing one
      // (a dialog handing focus back, or Tab) must not scroll the page.
      className="pointer-events-none sticky top-0 z-20 h-(--site-bar) shrink-0 [&_:is(a,button)]:scroll-mt-[calc(-1*var(--site-bar)-8px)]"
    >
      <div className="mx-auto max-w-[1240px] px-6 pt-2 max-md:px-2">
        {/* Three columns once the parts fit, so they sit at the page's centre whatever flanks them; before that, the two ends. */}
        <div className="pointer-events-auto flex h-14 items-center justify-between gap-4 rounded-2xl border border-line bg-surface-1 px-4 shadow-(--shadow-bar) max-md:h-[52px] max-md:gap-2 max-md:px-3 md:grid md:grid-cols-[1fr_auto_1fr]">
          <a
            href={home}
            aria-label={`${APP_NAME}, home`}
            className="flex h-8 items-center gap-2 justify-self-start rounded-md text-ink"
          >
            <Cicada flap="greet" className="h-[11px]" />
            <span className="text-[13px] font-semibold tracking-[-0.015em]">{APP_NAME}</span>
          </a>
          {parts}
          <div className="flex items-center justify-self-end md:col-start-3">{children}</div>
        </div>
      </div>
    </header>
  );
}

/**
 * The page's parts, in a group of their own. A soft highlight slides to the
 * link under the pointer or the keyboard, and rests on the part being read.
 * A window too narrow for them leaves them out.
 */
export function BarParts({
  here = null,
  page = "",
}: {
  here?: PartId | null;
  /** The landing page's address, from a page that is not it and runs no script. */
  page?: string;
}) {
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
          href={`${page}#${id}`}
          data-key={id}
          aria-current={here === id ? "location" : undefined}
          className={cx(
            BAR_TEXT,
            "relative aria-[current]:text-ink",
            // No script slides the highlight there, so each link lights up by itself.
            page && "hover:bg-press focus-visible:bg-press",
          )}
        >
          {label}
        </a>
      ))}
    </nav>
  );
}
