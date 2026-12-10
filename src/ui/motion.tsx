import type { CSSProperties, ElementType, ReactNode } from "react";
import { cx } from "./primitives";
import { useScrollProgress } from "./scroll";

/**
 * Brings its content up into place as it scrolls into view, following the
 * scroll: the entrance every section of a page shares. `delay` starts it a
 * little later than its neighbours, as a share of the entrance.
 */
export function Rise({
  as: Tag = "div",
  children,
  delay = 0,
  className,
}: {
  as?: ElementType;
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const ref = useScrollProgress<HTMLElement>("enter", undefined, delay);
  return (
    <Tag ref={ref} className={cx("rise-in", className)}>
      {children}
    </Tag>
  );
}

/**
 * A few pixels that grow into a corner of their card while it is hovered or
 * focused: the top right one, or the bottom right. The card needs the `group`
 * class and to clip its overflow.
 */
export function PixelCorner({ corner = "tr" }: { corner?: "tr" | "br" }) {
  return (
    <span aria-hidden="true" className="pixel-corner" data-corner={corner}>
      {[0, 1, 2, 3, 4, 5].map((n) => (
        <i key={n} style={{ "--n": n } as CSSProperties} />
      ))}
    </span>
  );
}
