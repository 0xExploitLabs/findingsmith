/** Whether the visitor asked for less motion. Read it when needed: it can change while the page is open. */
export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * A few pixels that step into the top right corner of their card while it is
 * hovered or focused. The card needs the `group` class and to clip its overflow.
 */
export function PixelCorner() {
  return (
    <span aria-hidden="true" className="pixel-corner">
      <i />
      <i />
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}
