/*
 * A press the visitor made on the playing demo, repeated inside the frame.
 * The page catches it over the frame, which takes no input while the script
 * runs, so the frame gives the app the events the press would have been.
 */

const FOCUSABLE =
  'a[href], button, input, textarea, select, [contenteditable="true"], [tabindex]:not([tabindex="-1"])';

/** Presses the pointer on what is at a point, with what a press does: the events, then the focus. */
export function press(x: number, y: number): Element | null {
  const target = document.elementFromPoint(x, y);
  if (!target) return null;
  const at = { ...pointerAt(x, y), buttons: 1 };
  target.dispatchEvent(new PointerEvent("pointerdown", at));
  if (target.dispatchEvent(new MouseEvent("mousedown", at))) {
    const field = target.closest<HTMLElement>(FOCUSABLE);
    if (field) field.focus();
    else if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }
  return target;
}

/** Lifts it: a click, when it comes up on what it went down on. */
export function lift(x: number, y: number, pressed: Element | null): void {
  const target = document.elementFromPoint(x, y);
  if (!target) return;
  const at = pointerAt(x, y);
  target.dispatchEvent(new PointerEvent("pointerup", at));
  target.dispatchEvent(new MouseEvent("mouseup", at));
  if (target === pressed) target.dispatchEvent(new MouseEvent("click", at));
}

function pointerAt(x: number, y: number): PointerEventInit {
  return {
    bubbles: true,
    cancelable: true,
    composed: true,
    view: window,
    clientX: x,
    clientY: y,
    button: 0,
    detail: 1,
    pointerId: 1,
    pointerType: "mouse",
    isPrimary: true,
  };
}
