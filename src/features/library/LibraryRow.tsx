import { Check } from "lucide-react";
import { formatScore } from "../../domain/cvss";
import { Badge, cx, SEVERITY_CLASS } from "../../ui/primitives";
import { type LibraryItem, placeOf } from "./items";

/** One entry in the list: a box to tick it, its title and place, and its score. */
export function Row({
  item,
  highlighted,
  ticked,
  inReport,
  onHighlight,
  onToggle,
  onAdd,
}: {
  item: LibraryItem;
  highlighted: boolean;
  ticked: boolean;
  inReport: boolean;
  onHighlight: () => void;
  onToggle: () => void;
  onAdd: () => void;
}) {
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the listbox around it takes the keys
    <div
      id={`library-option-${item.id}`}
      data-id={item.id}
      role="option"
      aria-selected={ticked}
      // The listbox holds the focus and points at the highlighted option.
      tabIndex={-1}
      onClick={onHighlight}
      onDoubleClick={onAdd}
      className={cx(
        "group flex cursor-default items-start gap-2 rounded-control px-1.5 py-1.5 transition-colors duration-(--dur-press)",
        highlighted ? "bg-press" : "hover:bg-hover",
      )}
    >
      {/* A pointer shortcut for Space on the option. */}
      <span
        aria-hidden="true"
        data-tick
        onClick={(e) => {
          e.stopPropagation();
          onToggle();
        }}
        onDoubleClick={(e) => e.stopPropagation()}
        className="flex size-5 shrink-0 cursor-pointer items-center justify-center"
      >
        <span
          className={cx(
            "flex size-4 items-center justify-center rounded-[4px] border transition-colors duration-(--dur-press)",
            ticked
              ? "border-accent bg-accent text-ink-inverse"
              : "border-line-strong bg-surface-1 group-hover:border-line-hover",
          )}
        >
          {ticked ? <Check className="size-3" strokeWidth={3} /> : null}
        </span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-ui text-ink">{item.title || "Untitled entry"}</span>
        <span className="flex min-w-0 items-center gap-1.5 text-small text-ink-faint">
          <span className="truncate">{placeOf(item).join(" · ")}</span>
          {item.source === "mine" ? <Badge>Mine</Badge> : null}
          {inReport ? <Badge>In report</Badge> : null}
        </span>
      </span>
      <span
        className={cx(
          "mt-0.5 shrink-0 font-mono text-small font-semibold tabular-nums",
          item.score && SEVERITY_CLASS[item.score.severity].text,
        )}
      >
        {item.score ? formatScore(item.score.score) : ""}
      </span>
    </div>
  );
}
