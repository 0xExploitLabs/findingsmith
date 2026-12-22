/** Whether the visitor asked for less motion. Read it when needed: it can change while the page is open. */
export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * A few pixels in the top right corner of what holds them. On a card they step
 * in while it is hovered or focused: the card needs the `group` class and to
 * clip its overflow. `shown` keeps them there.
 */
export function PixelCorner({ shown }: { shown?: boolean }) {
  return (
    <span aria-hidden="true" className="pixel-corner" data-shown={shown ? "" : undefined}>
      <i />
      <i />
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}
