import { cx } from "../../ui/primitives";

/**
 * The quiet mark of something still to do: a small hollow ring in the faint
 * ink, beside words that say what. A finished thing carries no mark at all.
 */
export function NeedsMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "flex size-4 shrink-0 items-center justify-center before:size-[7px] before:rounded-full before:border-[1.5px] before:border-ink-faint",
        className,
      )}
    />
  );
}
