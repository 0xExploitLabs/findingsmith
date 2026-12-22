import { Check, CircleAlert, LoaderCircle } from "lucide-react";
import { place } from "../../data/db";
import type { SaveState as State } from "../../state/useWorkspace";
import { cx, IconButton } from "../../ui/primitives";
import { Tooltip } from "../../ui/Tooltip";

/** Where it is kept is part of the answer: there is no account behind it. */
const WORDS: Record<State, string> = {
  saved: `Saved ${place.within}`,
  saving: "Saving",
  error: "Not saved",
};

const ICONS: Record<State, React.ReactNode> = {
  saved: <Check />,
  saving: <LoaderCircle className="animate-spin" />,
  error: <CircleAlert />,
};

/**
 * Whether the project is stored: "Saved in this browser" or "on this computer", "Saving", or
 * "Not saved" with a retry. `compact` is the icon alone, named by a tooltip.
 */
export function SaveState({
  state,
  onRetry,
  compact,
}: {
  state: State;
  onRetry: () => void;
  compact?: boolean;
}) {
  if (compact && state === "error") {
    return (
      <IconButton
        label="Not saved. Retry"
        tooltipSide="right"
        onClick={onRetry}
        className="text-danger enabled:hover:text-danger [&_svg]:size-3.5"
      >
        {ICONS.error}
      </IconButton>
    );
  }
  const status = (
    <span
      role="status"
      aria-label={compact ? WORDS[state] : undefined}
      className={cx(
        "flex min-w-0 items-center gap-2 text-small [&_svg]:size-3.5 [&_svg]:shrink-0",
        state === "error" ? "text-danger" : "text-ink-faint",
        compact && "size-control-sm justify-center",
      )}
    >
      {compact ? (
        ICONS[state]
      ) : (
        <>
          {/* As wide as the icons of the rows above, so its words start where theirs do. */}
          <span className="flex size-4 shrink-0 items-center justify-center">{ICONS[state]}</span>
          <span className="truncate">{WORDS[state]}</span>
        </>
      )}
    </span>
  );
  return (
    <span className="flex min-w-0 items-center gap-2">
      {compact ? (
        <Tooltip label={WORDS[state]} side="right">
          {status}
        </Tooltip>
      ) : (
        status
      )}
      {state === "error" && !compact ? (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-[4px] text-small font-medium text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink"
        >
          Retry
        </button>
      ) : null}
    </span>
  );
}
