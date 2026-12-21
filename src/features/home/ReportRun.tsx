import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { readCvss } from "../../domain/cvss";
import { splitSections } from "../../markdown/sections";
import { reducedMotion } from "../../ui/motion";
import { PixelField } from "../../ui/PixelField";
import { cx } from "../../ui/primitives";
import { ReportFindingsTable, ReportProperties, ReportSummary } from "./ReportPages";
import { ReportContents, ReportCover, ReportSheet } from "./ReportSheet";
import {
  SAMPLE_ACCENT,
  SAMPLE_ASSETS,
  SAMPLE_BODY,
  SAMPLE_CONTENTS,
  SAMPLE_COUNTS,
  SAMPLE_FINDINGS,
  SAMPLE_PARTICULARS,
  SAMPLE_PARTIES,
  SAMPLE_PROPERTIES,
  SAMPLE_SUMMARY,
  SAMPLE_TITLE,
  SAMPLE_VECTOR,
  SAMPLE_VERSIONS,
  SAMPLE_WEAKNESS,
} from "./sample";

/** The report's parts, in the order it prints them. */
const PARTS: [string, string][] = [
  ["Cover", "Client, title, date and what was found."],
  ["Document properties", "Version, classification, testers and reviewer, and the history."],
  ["Contents", "Every section and finding, with its page."],
  ["Executive summary", "What was found, for the people who decide, with the risk overview."],
  ["Findings summary", "Every finding by ID, severity and score."],
  ["The findings", "Score, affected assets, then the write-up, one finding at a time."],
];

/* Pinning: on a wide window that allows motion the run is held on screen and
   the vertical scroll moves it sideways. It never holds for more than one
   window height. Elsewhere the run is a row you scroll sideways yourself. */
const PIN_QUERY = "(min-width: 1024px) and (prefers-reduced-motion: no-preference)";
const clamp = (x: number) => Math.min(1, Math.max(0, x));

function usePinned(): boolean {
  const [pinned, setPinned] = useState(false);
  useEffect(() => {
    const query = matchMedia(PIN_QUERY);
    const update = () => setPinned(query.matches && !reducedMotion());
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return pinned;
}

/**
 * The report as it prints: its six kinds of page side by side, and beside
 * them what each part is. Every scroll position shows whole, readable pages.
 */
export function ReportRun() {
  const pinned = usePinned();
  const section = useRef<HTMLElement>(null);
  const run = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  /** How far the run travels sideways, and for how much scrolling it is held: both in pixels. */
  const [{ travel, hold }, setSpan] = useState({ travel: 0, hold: 0 });

  // The run's overhang is measured when the layout changes, never while scrolling.
  useEffect(() => {
    const el = run.current;
    if (!el) return;
    const measure = () => {
      const pages = el.firstElementChild as HTMLElement | null;
      const travel = Math.max(0, (pages?.scrollWidth ?? 0) - el.clientWidth);
      const hold = Math.min(travel, window.innerHeight);
      setSpan((old) => (old.travel === travel && old.hold === hold ? old : { travel, hold }));
    };
    measure();
    const resized = new ResizeObserver(measure);
    resized.observe(el);
    if (el.firstElementChild) resized.observe(el.firstElementChild);
    window.addEventListener("resize", measure);
    return () => {
      resized.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  // Pinned: the section is a window taller than its screen, at most, and the
  // scroll through it slides the pages along. Only a transform is written.
  useEffect(() => {
    const el = section.current;
    const pages = run.current?.firstElementChild as HTMLElement | null | undefined;
    const scroller = el?.closest<HTMLElement>("[data-scroller]");
    if (!pinned || !el || !pages || !scroller || !hold) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const p = clamp(-el.getBoundingClientRect().top / hold);
      pages.style.transform = `translate3d(${(-p * travel).toFixed(1)}px, 0, 0)`;
      setCurrent(Math.round(p * (PARTS.length - 1)));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    scroller.addEventListener("scroll", schedule, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      scroller.removeEventListener("scroll", schedule);
      pages.style.removeProperty("transform");
    };
  }, [pinned, hold, travel]);

  // Scrolled sideways by hand: the part named is the page nearest the start.
  const onRunScroll = () => {
    const el = run.current;
    if (pinned || !el || !travel) return;
    setCurrent(Math.round(clamp(el.scrollLeft / travel) * (PARTS.length - 1)));
  };

  const go = (i: number) => {
    const el = section.current;
    const scroller = el?.closest<HTMLElement>("[data-scroller]");
    const p = i / (PARTS.length - 1);
    if (pinned && el && scroller) {
      const top = el.getBoundingClientRect().top + scroller.scrollTop;
      scroller.scrollTo({ top: top + p * hold, behavior: "smooth" });
    } else {
      run.current?.scrollTo({ left: p * travel, behavior: reducedMotion() ? "instant" : "smooth" });
    }
  };

  return (
    <>
      {/* The colour field arrives as loose pixels that close into a solid edge. */}
      <div className="h-28 sm:h-36">
        <PixelField shape="rise" />
      </div>
      <section
        ref={section}
        id="report"
        aria-labelledby="report-title"
        className="relative bg-field text-on-field"
        style={pinned && hold ? { height: `calc(100svh + ${hold}px)` } : undefined}
      >
        <div
          className={cx(
            "overflow-x-clip",
            pinned ? "sticky top-0 flex h-svh items-center pt-[68px]" : "py-16 sm:py-20",
          )}
        >
          {/* On a wide window the words stand beside the pages; on a narrow one the pages come between the heading and the list. */}
          <div className="mx-auto grid w-full max-w-[1240px] content-center gap-x-14 gap-y-8 px-6 lg:grid-cols-[300px_minmax(0,1fr)] lg:grid-rows-[auto_auto]">
            <div className="lg:col-start-1 lg:row-start-1 lg:self-end">
              <h2
                id="report-title"
                className="text-balance font-display text-[40px] italic leading-[1.02] tracking-[-0.02em] sm:text-[48px]"
              >
                Structured the way consultancies write them
              </h2>
            </div>
            <ol className="grid gap-1 max-lg:order-last max-lg:grid-cols-2 max-sm:grid-cols-1 lg:col-start-1 lg:row-start-2 lg:self-start">
              {PARTS.map(([name, text], i) => (
                <li key={name}>
                  <button
                    type="button"
                    onClick={() => go(i)}
                    aria-current={i === current ? "step" : undefined}
                    className={cx(
                      "w-full rounded-card px-3 py-2 text-left transition-colors duration-(--dur-menu)",
                      i === current ? "bg-on-field/10" : "hover:bg-on-field/5",
                    )}
                  >
                    {/* Faded words keep 85% of the ink: on the field, less falls under 4.5:1. */}
                    <span
                      className={cx(
                        "flex items-baseline gap-2.5 text-[15px] font-medium",
                        i !== current && "text-on-field/85",
                      )}
                    >
                      <span className="w-4 font-mono text-[12px] tabular-nums text-on-field/85">
                        {i + 1}
                      </span>
                      {name}
                    </span>
                    <span className="mt-0.5 block pl-[26px] text-[13.5px] leading-snug text-on-field/85">
                      {text}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
            {/* The pages reach out to the window's right edge. */}
            <div
              ref={run}
              onScroll={onRunScroll}
              className={cx(
                "report-run -my-16 py-16 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mr-[calc((min(100vw,1240px)-100vw)/2-24px)] lg:self-center",
                pinned
                  ? "overflow-hidden"
                  : "-mx-6 snap-x snap-mandatory overflow-x-auto scroll-px-6 px-6 [scrollbar-width:none] lg:ml-0",
              )}
            >
              <Pages />
            </div>
          </div>
        </div>
      </section>
      <div className="h-28 sm:h-36">
        <PixelField shape="fall" />
      </div>
    </>
  );
}

/** The six pages, each at the width the run gives a page. */
function Pages() {
  const score = useMemo(() => {
    const read = readCvss(SAMPLE_VECTOR);
    return read.ok ? read.cvss : null;
  }, []);
  const sections = useMemo(() => splitSections(SAMPLE_BODY), []);
  const properties = useMemo(
    () => [
      {
        label: "Affected assets",
        value: SAMPLE_ASSETS.map((asset) => <div key={asset}>{asset}</div>),
      },
      { label: "Weakness", value: <span className="text-accent">{SAMPLE_WEAKNESS}</span> },
    ],
    [],
  );
  const page = (node: ReactNode) => <div className="run-page shrink-0 snap-start">{node}</div>;
  return (
    // The padding at its end keeps the last page off the window's edge.
    <div className="flex w-max gap-6 will-change-transform lg:gap-8 lg:pr-12">
      {page(
        <ReportCover
          parties={SAMPLE_PARTIES}
          accent={SAMPLE_ACCENT}
          counts={SAMPLE_COUNTS}
          particulars={SAMPLE_PARTICULARS}
          size="a4"
          page="cover"
        />,
      )}
      {page(
        <ReportProperties
          parties={SAMPLE_PARTIES}
          rows={SAMPLE_PROPERTIES}
          history={SAMPLE_VERSIONS}
          size="a4"
          page="properties"
        />,
      )}
      {page(
        <ReportContents
          parties={SAMPLE_PARTIES}
          entries={SAMPLE_CONTENTS}
          size="a4"
          page="contents"
        />,
      )}
      {page(
        <ReportSummary
          parties={SAMPLE_PARTIES}
          paragraphs={SAMPLE_SUMMARY}
          counts={SAMPLE_COUNTS}
          size="a4"
          page="summary"
        />,
      )}
      {page(
        <ReportFindingsTable
          parties={SAMPLE_PARTIES}
          findings={SAMPLE_FINDINGS}
          size="a4"
          page="findings"
        />,
      )}
      {page(
        <ReportSheet
          title={SAMPLE_TITLE}
          score={score}
          sections={sections}
          parties={SAMPLE_PARTIES}
          properties={properties}
          size="a4"
          page="finding"
        />,
      )}
    </div>
  );
}
