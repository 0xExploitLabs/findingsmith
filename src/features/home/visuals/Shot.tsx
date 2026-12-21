import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { cx } from "../../../ui/primitives";

/**
 * A picture of the app, drawn from the app's own parts. It is laid out at
 * `width` and zoomed to the room it is given, so it stays sharp at any size
 * and keeps the proportions of the real screen. It is only a picture: it
 * takes no focus, assistive technology skips it, and `alt` says what it shows.
 * `max` caps how far it may grow past its own width.
 */
export function Shot({
  width,
  max = 1,
  alt,
  className,
  frameClassName,
  children,
}: {
  width: number;
  max?: number;
  alt: string;
  className?: string;
  frameClassName?: string;
  children: ReactNode;
}) {
  const box = useRef<HTMLElement>(null);
  const [zoom, setZoom] = useState(1);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const room = el.clientWidth;
      if (room) setZoom(Math.min(max, Math.round((room / width) * 1000) / 1000));
    };
    measure();
    const resized = new ResizeObserver(measure);
    resized.observe(el);
    return () => resized.disconnect();
  }, [width, max]);
  return (
    // Its own width never widens its column: the picture is fitted to the column instead.
    <figure ref={box} className={cx("m-0 min-w-0 [contain:inline-size]", className)}>
      <figcaption className="sr-only">{alt}</figcaption>
      <div
        inert
        aria-hidden="true"
        className={cx(
          "shot mx-auto select-none overflow-hidden rounded-dialog border border-line-strong bg-surface-1 text-ui text-ink shadow-page",
          frameClassName,
        )}
        style={{ width, zoom }}
      >
        {children}
      </div>
    </figure>
  );
}
