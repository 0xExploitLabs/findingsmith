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

/** The words of the bar and its menu, in the capitals of the app's own data. */
export const BAR_LABEL =
  "whitespace-nowrap font-mono text-[12px] font-medium uppercase tracking-[0.04em]";

/**
 * What the pointer does to the bar's words: a block of the field's blue, in
 * its ink. On the menu's sheet, which is that blue already, the two swap.
 */
const BLOCK = "rounded-md transition-colors duration-200 ease-(--ease-out)";
export const BAR_BLOCK = {
  page: `${BLOCK} hover:bg-field hover:text-on-field`,
  sheet: `${BLOCK} hover:bg-on-field hover:text-field`,
};

/** The bar's line: three columns once there is room, so the parts sit at the page's centre whatever flanks them; before that, spread evenly. */
export const BAR_ROW =
  "relative z-10 mx-auto flex max-w-[1240px] items-center justify-between gap-2 px-6 pt-4 max-md:px-4 lg:grid lg:grid-cols-[1fr_auto_1fr]";

/** One of the bar's pieces: a solid box of its own, with the page running past it on every side. */
export const BAR_PIECE =
  "bar-piece pointer-events-auto flex items-center gap-0.5 rounded-lg border border-line bg-surface-1 p-px text-ink";

/** The piece with the mark and the name. */
export const BAR_MARK = cx(BAR_PIECE, "h-[42px] gap-2 justify-self-start px-3.5 max-md:h-12");

/** What a piece holds sits 2px inside its edge. */
export const BAR_CELL = cx(BAR_BLOCK.page, BAR_LABEL, "flex h-[38px] items-center");

/** The bar's one action. */
export const BAR_ACTION = cx(
  BAR_LABEL,
  "field-action flex h-[38px] select-none items-center rounded-md bg-field px-4 text-on-field transition-[scale,background-color,opacity,visibility] duration-(--dur-press) ease-(--ease-enter) active:scale-[0.97] max-md:h-11 max-md:px-3.5",
);

/** The phone's menu, which the bar's menu button opens. */
export const MENU_ID = "site-menu";
