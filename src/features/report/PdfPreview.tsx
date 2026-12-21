import { Minus, MoveHorizontal, Plus } from "lucide-react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { IconButton } from "../../ui/primitives";
import { keepPlace, keptPlace, type Zoom } from "./usePreview";

/** CSS pixels to a printed point at 100%, as a PDF reader shows a page. */
const PX_PER_PT = 96 / 72;
const STEPS = [0.5, 0.67, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 2];
const GAP = 16;
const PAD_TOP = 24;
/** Room under the last page for the floating zoom bar. */
const PAD_BOTTOM = 80;
const PAD_X = 24;
/** The report is A4 throughout: its pages are laid out at this size until the first is read. */
const A4 = { w: 595.28, h: 841.89 };

/**
 * The report, page by page, on the canvas. It keeps its place when a new
 * render arrives and when it is opened again, and only pages near the view
 * are drawn. A page shows its last drawing until the new one is ready, so a
 * rebuild never flashes blank.
 */
export function PdfPreview({
  doc,
  projectId,
  jump,
}: {
  doc: PDFDocumentProxy;
  projectId: string;
  /** A page to scroll to, from 1; `n` asks again for the same page. */
  jump: { page: number; n: number } | null;
}) {
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  const [size, setSize] = useState(A4);
  const [zoom, setZoom] = useState<Zoom>(() => keptPlace(projectId).zoom);
  /** Where the top of the view is, in pages from the top of the canvas, with the fraction. */
  const place = useRef(keptPlace(projectId).place);
  const [current, setCurrent] = useState(1);
  const total = doc.numPages;

  useEffect(() => {
    let live = true;
    void doc.getPage(1).then((page) => {
      const { width: w, height: h } = page.getViewport({ scale: 1 });
      if (live) setSize((s) => (s.w === w && s.h === h ? s : { w, h }));
    });
    return () => {
      live = false;
    };
  }, [doc]);

  useEffect(() => {
    if (!scroller) return;
    const observer = new ResizeObserver(() => setWidth(scroller.clientWidth));
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [scroller]);

  const fit = width ? Math.min(2, Math.max(0.25, (width - PAD_X * 2) / (size.w * PX_PER_PT))) : 1;
  const shown = zoom === "fit" ? fit : zoom;
  const scale = shown * PX_PER_PT;
  const pageW = Math.round(size.w * scale);
  const pageH = Math.round(size.h * scale);
  const stride = pageH + GAP;

  const follow = () => {
    if (!scroller) return;
    place.current = scroller.scrollTop / stride;
    const line = scroller.scrollTop + scroller.clientHeight * 0.4 - PAD_TOP;
    setCurrent(Math.min(total, Math.max(1, Math.floor(line / stride) + 1)));
    keepPlace(projectId, place.current, zoom);
  };

  // Back to the same place whenever the pages change size, and on opening.
  // biome-ignore lint/correctness/useExhaustiveDependencies: placed again only when the layout changes
  useLayoutEffect(() => {
    if (!scroller || !width) return;
    scroller.scrollTop = place.current * stride;
    scroller.scrollLeft = (scroller.scrollWidth - scroller.clientWidth) / 2;
    follow();
  }, [scroller, width, stride, total]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: only when a jump is asked for
  useEffect(() => {
    if (!scroller || !jump || !width) return;
    scroller.scrollTop = PAD_TOP + (jump.page - 1) * stride - GAP;
    follow();
  }, [jump, scroller, width]);

  const zoomBy = (direction: 1 | -1) => {
    const next =
      direction > 0
        ? STEPS.find((s) => s > shown + 0.005)
        : [...STEPS].reverse().find((s) => s < shown - 0.005);
    if (next) setZoom(next);
  };

  return (
    <>
      <div
        ref={setScroller}
        onScroll={follow}
        className="absolute inset-0 overflow-auto overscroll-contain"
      >
        <div
          className="flex flex-col items-center"
          style={{
            width: Math.max(width, pageW + PAD_X * 2),
            paddingTop: PAD_TOP,
            paddingBottom: PAD_BOTTOM,
            gap: GAP,
          }}
        >
          {width
            ? Array.from({ length: total }, (_, i) => (
                <PdfPage
                  // biome-ignore lint/suspicious/noArrayIndexKey: a page is its number
                  key={i}
                  doc={doc}
                  number={i + 1}
                  total={total}
                  scale={scale}
                  width={pageW}
                  height={pageH}
                  root={scroller}
                />
              ))
            : null}
        </div>
      </div>
      <div
        role="toolbar"
        aria-label="Zoom"
        data-floating-bar=""
        className="absolute bottom-4 left-1/2 flex h-10 -translate-x-1/2 items-center gap-0.5 rounded-card border border-line-strong bg-surface-1 px-1 shadow-float"
      >
        <IconButton
          label="Zoom out"
          tooltipSide="top"
          disabled={shown <= (STEPS[0] ?? 0) + 0.005}
          onClick={() => zoomBy(-1)}
        >
          <Minus />
        </IconButton>
        <button
          type="button"
          aria-label={`Zoom ${Math.round(shown * 100)}%, show at 100%`}
          onClick={() => setZoom(1)}
          className="h-control-sm min-w-12 rounded-control px-1 text-ui tabular-nums text-ink transition-colors duration-(--dur-press) hover:bg-hover"
        >
          {Math.round(shown * 100)}%
        </button>
        <IconButton
          label="Zoom in"
          tooltipSide="top"
          disabled={shown >= (STEPS[STEPS.length - 1] ?? 2) - 0.005}
          onClick={() => zoomBy(1)}
        >
          <Plus />
        </IconButton>
        <IconButton
          label="Fit to width"
          tooltipSide="top"
          aria-pressed={zoom === "fit"}
          onClick={() => setZoom("fit")}
          className={zoom === "fit" ? "text-ink" : undefined}
        >
          <MoveHorizontal />
        </IconButton>
        <span aria-hidden="true" className="mx-1 h-4 w-px bg-line-strong" />
        <span className="whitespace-nowrap px-2 text-ui tabular-nums text-ink-muted">
          Page {current} of {total}
        </span>
      </div>
    </>
  );
}

/**
 * One page: a white sheet the size of the page at this zoom, drawn once it
 * comes near the view and let go when it is far, so a long report does not
 * hold every page's pixels. A new file or zoom is drawn off screen first and
 * then swapped in, so the sheet always shows its last drawing.
 */
function PdfPage({
  doc,
  number,
  total,
  scale,
  width,
  height,
  root,
}: {
  doc: PDFDocumentProxy;
  number: number;
  total: number;
  scale: number;
  width: number;
  height: number;
  root: HTMLElement | null;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const painted = useRef<{ doc: PDFDocumentProxy; scale: number } | null>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el || !root) return;
    const observer = new IntersectionObserver(([entry]) => setNear(!!entry?.isIntersecting), {
      root,
      rootMargin: "100% 0px",
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [root]);

  useEffect(() => {
    const target = canvas.current;
    if (!target) return;
    if (!near) {
      target.width = 0;
      target.height = 0;
      painted.current = null;
      return;
    }
    if (painted.current?.doc === doc && painted.current.scale === scale) return;
    let live = true;
    let task: RenderTask | null = null;
    void (async () => {
      try {
        const page = await doc.getPage(number);
        if (!live) return;
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale: scale * ratio });
        const buffer = document.createElement("canvas");
        buffer.width = Math.ceil(viewport.width);
        buffer.height = Math.ceil(viewport.height);
        task = page.render({ canvas: buffer, viewport });
        await task.promise;
        if (!live) return;
        target.width = buffer.width;
        target.height = buffer.height;
        target.getContext("2d")?.drawImage(buffer, 0, 0);
        painted.current = { doc, scale };
      } catch {
        // Cancelled for a newer file or zoom, or the file was closed for a newer one.
      }
    })();
    return () => {
      live = false;
      task?.cancel();
    };
  }, [doc, number, scale, near]);

  return (
    <div
      ref={box}
      className="relative shrink-0 bg-sheet shadow-page"
      style={{ width, height }}
      data-page={number}
    >
      <canvas
        ref={canvas}
        role="img"
        aria-label={`Page ${number} of ${total}`}
        className="absolute inset-0 size-full"
      />
    </div>
  );
}
