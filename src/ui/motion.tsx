import type { CSSProperties } from "react";

/** Whether the visitor asked for less motion. Read it when needed: it can change while the page is open. */
export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * A few pixels that step into a corner of their card while it is hovered or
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
