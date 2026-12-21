import {
  type FocusEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefCallback,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

export type TooltipSide = "bottom" | "top" | "right";

/** Once one tooltip has shown, the next shows at once, as the pointer runs along a toolbar. */
let warmUntil = 0;
const DELAY = 450;
const GAP = 6;

/** The props a tooltip's anchor takes: where it is, and when the pointer or focus is on it. */
export interface TooltipAnchorProps<T extends HTMLElement> {
  ref: RefCallback<T>;
  onPointerEnter: () => void;
  onPointerLeave: () => void;
  onPointerDown: () => void;
  onFocus: (e: FocusEvent<T>) => void;
  onBlur: () => void;
}

/**
 * A tooltip for an element of your own: spread `anchor` on it and render
 * `tooltip` anywhere beside it. Use `Tooltip` to wrap an element instead, or
 * give `IconButton` a label, which shows one already.
 *
 * The tooltip repeats what the element's accessible name says, so it is hidden
 * from assistive technology; a shortcut goes in `aria-keyshortcuts`.
 */
export function useTooltip<T extends HTMLElement>(
  label: ReactNode,
  {
    shortcut,
    side = "bottom",
    ref: outer,
  }: { shortcut?: string; side?: TooltipSide; ref?: Ref<T> } = {},
): { anchor: TooltipAnchorProps<T>; tooltip: ReactNode } {
  const element = useRef<T | null>(null);
  const [shown, setShown] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const show = useCallback((now: boolean) => {
    clearTimeout(timer.current);
    if (now || Date.now() < warmUntil) setShown(true);
    else timer.current = setTimeout(() => setShown(true), DELAY);
  }, []);
  const hide = useCallback(() => {
    clearTimeout(timer.current);
    setShown((was) => {
      if (was) warmUntil = Date.now() + 400;
      return false;
    });
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  // Escape and scrolling put it away, as a pointer leaving would.
  useEffect(() => {
    if (!shown) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && hide();
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", hide, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", hide, true);
    };
  }, [shown, hide]);

  const ref = useCallback(
    (node: T | null) => {
      element.current = node;
      if (typeof outer === "function") outer(node);
      else if (outer) outer.current = node;
    },
    [outer],
  );

  return {
    anchor: {
      ref,
      onPointerEnter: () => show(false),
      onPointerLeave: hide,
      onPointerDown: hide,
      // Only focus from the keyboard: a click focuses too, and the pointer already said where it is.
      onFocus: (e) => e.currentTarget.matches(":focus-visible") && show(true),
      onBlur: hide,
    },
    tooltip: shown ? (
      <Bubble anchor={element} side={side} label={label} shortcut={shortcut} />
    ) : null,
  };
}

/**
 * Names the element it wraps when it is hovered or focused from the keyboard.
 *
 * ```tsx
 * <Tooltip label="Needs remediation and a CVSS score">
 *   <span className="size-1.5 rounded-full border border-ink-faint" />
 * </Tooltip>
 * ```
 *
 * The wrapper is an inline-flex span. Give the element its own accessible name.
 */
export function Tooltip({
  label,
  shortcut,
  side,
  className,
  children,
}: {
  label: ReactNode;
  shortcut?: string;
  side?: TooltipSide;
  className?: string;
  children: ReactElement | ReactElement[];
}) {
  const { anchor, tooltip } = useTooltip<HTMLSpanElement>(label, { shortcut, side });
  return (
    <span {...anchor} className={className ?? "inline-flex"}>
      {children}
      {tooltip}
    </span>
  );
}

function Bubble({
  anchor,
  side,
  label,
  shortcut,
}: {
  anchor: React.RefObject<HTMLElement | null>;
  side: TooltipSide;
  label: ReactNode;
  shortcut?: string;
}) {
  const bubble = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const a = anchor.current?.getBoundingClientRect();
    const b = bubble.current?.getBoundingClientRect();
    if (!a || !b) return;
    let left: number;
    let top: number;
    if (side === "right") {
      left = a.right + GAP;
      top = a.top + a.height / 2 - b.height / 2;
    } else {
      left = a.left + a.width / 2 - b.width / 2;
      top = side === "top" ? a.top - GAP - b.height : a.bottom + GAP;
      // No room below: above instead.
      if (side === "bottom" && top + b.height > window.innerHeight - 4)
        top = a.top - GAP - b.height;
    }
    setPos({
      left: Math.max(4, Math.min(left, window.innerWidth - b.width - 4)),
      top: Math.max(4, top),
    });
  }, [anchor, side]);

  return createPortal(
    <div
      ref={bubble}
      role="tooltip"
      aria-hidden="true"
      style={{ left: pos?.left ?? 0, top: pos?.top ?? 0, visibility: pos ? "visible" : "hidden" }}
      className="pointer-events-none fixed z-[300] flex max-w-[280px] items-center gap-2 rounded-control bg-ink px-2 py-1 text-small text-ink-inverse shadow-float animate-tooltip"
    >
      <span>{label}</span>
      {shortcut ? <span className="font-mono text-[11px] opacity-70">{shortcut}</span> : null}
    </div>,
    document.body,
  );
}
