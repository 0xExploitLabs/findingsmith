import { cx } from "../../ui/primitives";

/**
 * The buttons of the two site pages: "solid" is the one main action, a block
 * of the field's blue in its ink, the same in both themes and the same as the
 * bar's; "soft" sits beside it; "field" stands on the sky blue field. "sm" is
 * the size the header uses.
 */
export function siteButton(
  kind: "solid" | "soft" | "field",
  className?: string,
  size: "md" | "sm" = "md",
): string {
  return cx(
    "inline-flex select-none items-center justify-center whitespace-nowrap font-medium transition-[scale,background-color,border-color] duration-(--dur-press) ease-(--ease-enter) active:scale-[0.97] [&_svg]:shrink-0",
    size === "md"
      ? "h-11 gap-2 rounded-[10px] px-5 text-[14.5px] [&_svg]:size-4"
      : "h-9 gap-1.5 rounded-lg px-3.5 text-[13.5px] [&_svg]:size-3.5",
    kind === "solid" && "field-action bg-field text-on-field",
    kind === "soft" &&
      "border border-line-strong bg-surface-2 text-ink hover:border-line-hover hover:bg-surface-3",
    kind === "field" && "bg-on-field text-sheet",
    className,
  );
}

/** The parts of the landing page the header links to, by the id of their section. */
export const PAGE_PARTS = [
  ["features", "Features"],
  ["library", "Library"],
  ["report", "Report"],
  ["faq", "FAQ"],
] as const;

export type PartId = (typeof PAGE_PARTS)[number][0];

/** Where "Skip to content" shows once the keyboard reaches it: in the bar, over the mark. */
export const SKIP_LINK =
  "pointer-events-none top-[18px] left-[max(2.25rem,calc(50%-584px))] z-30 opacity-0 shadow-float focus-visible:pointer-events-auto focus-visible:opacity-100 max-md:top-4 max-md:left-4";

/** The phone's menu, which the bar's menu button opens. */
export const MENU_ID = "site-menu";
