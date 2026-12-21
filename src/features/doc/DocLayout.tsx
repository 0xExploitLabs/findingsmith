import { type ReactNode, type RefObject, useEffect, useState } from "react";
import { headingLines } from "../../markdown/sections";
import { cx } from "../../ui/primitives";
import type { DocController } from "../editor/DocEditor";

/**
 * The layout both writing screens share: the top bar, the document in a
 * column of at most 720px centred in the space left of the rail, and the rail.
 * The document area is drawn anew for each `docKey`, so another finding opens
 * at its top; the rail is kept, with its tab and folded groups.
 */
export function DocLayout({
  bar,
  rail,
  docKey,
  body,
  editor,
  children,
}: {
  bar: ReactNode;
  rail: ReactNode;
  docKey: string;
  /** The write-up, whose `##` sections the outline lists. */
  body: string;
  editor: RefObject<DocController | null>;
  children: ReactNode;
}) {
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
        {bar}
        <div key={docKey} ref={setScroller} className="@container min-h-0 flex-1 overflow-y-auto">
          <div className="relative min-h-full">
            <article className="mx-auto w-full max-w-[calc(var(--container-column)+3rem)] px-6 pb-16 pt-8 sm:pt-10">
              {children}
            </article>
            {scroller ? <Outline body={body} editor={editor} scroller={scroller} /> : null}
          </div>
        </div>
      </div>
      {rail}
    </div>
  );
}

/**
 * The write-up's sections on the left edge, once it is longer than the
 * window: a mark for each, the one in view stronger, its name on hover or
 * focus, each a jump link. Only on a window 1280px wide or more, with room
 * beside the column.
 */
function Outline({
  body,
  editor,
  scroller,
}: {
  body: string;
  editor: RefObject<DocController | null>;
  scroller: HTMLElement;
}) {
  const titles = headingLines(body).map((h) => h.title);
  const [state, setState] = useState({ long: false, current: 0 });

  // biome-ignore lint/correctness/useExhaustiveDependencies: measured again whenever the text changes
  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const tops = editor.current?.outline() ?? [];
      // The write-up leaves room under its end; that room is not length.
      const long = scroller.scrollHeight - window.innerHeight * 0.4 > scroller.clientHeight;
      const line = scroller.getBoundingClientRect().top + 96;
      let current = 0;
      tops.forEach((t, i) => {
        if (t.top <= line) current = i;
      });
      setState((s) => (s.long === long && s.current === current ? s : { long, current }));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    schedule();
    scroller.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      scroller.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [body, scroller, editor]);

  if (!state.long || titles.length < 2) return null;
  return (
    <div className="pointer-events-none absolute inset-y-0 left-0 hidden min-[1280px]:@min-[848px]:block">
      <nav
        aria-label="Sections"
        className="group/outline pointer-events-auto sticky top-8 ml-2 mt-8 w-max max-w-[220px] rounded-card border border-transparent p-1 transition-[background-color,border-color,box-shadow] duration-(--dur-menu) hover:border-line-strong hover:bg-surface-1 hover:shadow-float focus-within:border-line-strong focus-within:bg-surface-1 focus-within:shadow-float"
      >
        <ol>
          {titles.map((title, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: two sections may share a name
            <li key={i}>
              <button
                type="button"
                aria-current={i === state.current ? "location" : undefined}
                onClick={() => editor.current?.revealSection(title)}
                className={cx(
                  "flex h-6 w-full items-center gap-2 rounded-[4px] px-1.5 text-left text-small transition-colors duration-(--dur-press) hover:bg-hover",
                  i === state.current ? "font-medium text-ink" : "text-ink-muted",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cx(
                    "h-0.5 shrink-0 rounded-full",
                    i === state.current ? "w-4 bg-ink-muted" : "w-2.5 bg-line-strong",
                  )}
                />
                <span className="max-w-0 truncate opacity-0 transition-opacity duration-(--dur-menu) group-hover/outline:max-w-[180px] group-hover/outline:opacity-100 group-focus-within/outline:max-w-[180px] group-focus-within/outline:opacity-100">
                  {title}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </nav>
    </div>
  );
}
