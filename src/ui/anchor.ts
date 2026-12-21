import { type RefObject, useLayoutEffect, useState } from "react";

export interface AnchoredPosition {
  top?: number;
  bottom?: number;
  left: number;
  maxHeight: number;
  /** The corner it grows from, for `transform-origin`: the one nearest its anchor. */
  origin: string;
}

/**
 * Where a popup sits next to its anchor: below it, or above when there is
 * more room there, its start or end aligned with the anchor's. The position
 * is all in offsets, never in a transform, so an opening animation that
 * scales the popup a little starts from where it will stay.
 */
export function useAnchoredPosition(
  open: boolean,
  anchor: RefObject<HTMLElement | null>,
  align: "start" | "end",
  width: number,
): AnchoredPosition {
  const [pos, setPos] = useState<AnchoredPosition>({
    top: 0,
    left: 0,
    maxHeight: 320,
    origin: "top left",
  });
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = anchor.current?.getBoundingClientRect();
      if (!r) return;
      const below = window.innerHeight - r.bottom - 12;
      const above = r.top - 12;
      const flip = below < 220 && above > below;
      const left = align === "end" ? r.right - width : r.left;
      setPos({
        ...(flip ? { bottom: window.innerHeight - r.top + 4 } : { top: r.bottom + 4 }),
        left: Math.max(8, Math.min(left, window.innerWidth - width - 8)),
        maxHeight: Math.max(160, flip ? above : below),
        origin: `${flip ? "bottom" : "top"} ${align === "end" ? "right" : "left"}`,
      });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, anchor, align, width]);
  return pos;
}
