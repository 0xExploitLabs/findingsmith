import { type RefObject, useId, useState } from "react";
import { formatScore, layoutVector, scoreVector } from "../../domain/cvss";
import { Button, cx, Dialog, Popover, SEVERITY_CLASS, SeverityBadge } from "../../ui/primitives";
import { useRail } from "../../ui/Rail";

/* The CVSS 3.1 base metrics, in the order the vector lists them. */
const METRICS = [
  {
    key: "AV",
    name: "Attack vector",
    hint: "Where the attacker has to be",
    values: [
      ["N", "Network"],
      ["A", "Adjacent"],
      ["L", "Local"],
      ["P", "Physical"],
    ],
  },
  {
    key: "AC",
    name: "Attack complexity",
    hint: "Conditions outside the attacker's control",
    values: [
      ["L", "Low"],
      ["H", "High"],
    ],
  },
  {
    key: "PR",
    name: "Privileges required",
    hint: "Access needed before the attack",
    values: [
      ["N", "None"],
      ["L", "Low"],
      ["H", "High"],
    ],
  },
  {
    key: "UI",
    name: "User interaction",
    hint: "Whether someone else has to act",
    values: [
      ["N", "None"],
      ["R", "Required"],
    ],
  },
  {
    key: "S",
    name: "Scope",
    hint: "Whether it reaches beyond the vulnerable component",
    values: [
      ["U", "Unchanged"],
      ["C", "Changed"],
    ],
  },
  {
    key: "C",
    name: "Confidentiality",
    hint: "Data the attacker can read",
    values: [
      ["N", "None"],
      ["L", "Low"],
      ["H", "High"],
    ],
  },
  {
    key: "I",
    name: "Integrity",
    hint: "Data the attacker can change",
    values: [
      ["N", "None"],
      ["L", "Low"],
      ["H", "High"],
    ],
  },
  {
    key: "A",
    name: "Availability",
    hint: "Service the attacker can deny",
    values: [
      ["N", "None"],
      ["L", "Low"],
      ["H", "High"],
    ],
  },
] as const;

type Picks = Record<string, string>;

const START: Picks = { AV: "N", AC: "L", PR: "N", UI: "N", S: "U", C: "N", I: "N", A: "N" };

/** The metric choices in a 3.1 vector; anything else starts from the defaults. */
function read(vector: string): Picks {
  if (!vector.startsWith("CVSS:3.1/")) return START;
  const picks = { ...START };
  for (const part of vector.split("/").slice(1)) {
    const [key, value] = part.split(":");
    const metric = METRICS.find((m) => m.key === key);
    if (metric && value && metric.values.some(([v]) => v === value)) picks[metric.key] = value;
  }
  return picks;
}

interface CalculatorProps {
  /** The finding's current vector, to start from. */
  vector: string;
  onClose: () => void;
  onUse: (vector: string) => void;
}

/** The calculator's three parts: the score its answers give, the questions, and its two buttons. */
function useCalculator({ vector, onClose, onUse }: CalculatorProps) {
  const [picks, setPicks] = useState<Picks>(() => read(vector.trim()));
  // A 4.0 vector is not read into these questions, and the one built here would take its place.
  const replaces4 = layoutVector(vector)?.version === "4.0";
  const built = `CVSS:3.1/${METRICS.map((m) => `${m.key}:${picks[m.key]}`).join("/")}`;
  const score = scoreVector(built);
  const name = useId();

  const result = score ? (
    <span className="flex shrink-0 items-center gap-2">
      <span
        className={cx(
          "font-mono text-[15px] font-semibold tabular-nums",
          SEVERITY_CLASS[score.severity].text,
        )}
      >
        {formatScore(score.score)}
      </span>
      <SeverityBadge severity={score.severity} />
    </span>
  ) : null;

  const metrics = (
    <div className="space-y-3">
      {replaces4 ? (
        <p role="note" className="rounded-control bg-warn-soft px-2.5 py-2 text-small text-ink">
          This finding has a CVSS 4.0 vector. The calculator builds 3.1 only, so it starts empty,
          and its vector would replace yours.
        </p>
      ) : null}
      {METRICS.map((m) => (
        <fieldset key={m.key} className="min-w-0">
          <legend className="mb-1 flex w-full flex-wrap items-baseline justify-between gap-x-3">
            <span className="shrink-0 text-ui font-medium text-ink">{m.name}</span>
            <span className="text-small text-ink-faint">{m.hint}</span>
          </legend>
          <div className="flex rounded-control border border-line-strong bg-surface-2 p-0.5">
            {m.values.map(([value, label]) => (
              <label key={value} className="min-w-0 flex-1">
                <input
                  type="radio"
                  name={`${name}-${m.key}`}
                  value={value}
                  checked={picks[m.key] === value}
                  onChange={() => setPicks((p) => ({ ...p, [m.key]: value }))}
                  className="peer sr-only"
                />
                <span className="flex h-6 cursor-pointer items-center justify-center truncate rounded-[4px] px-2 text-small text-ink-muted transition-colors duration-(--dur-press) hover:text-ink peer-checked:bg-surface-1 peer-checked:font-medium peer-checked:text-ink peer-checked:shadow-[0_0_0_1px_var(--color-line-strong)] peer-focus-visible:outline-2 peer-focus-visible:outline-accent">
                  {label}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <p className="break-all font-mono text-small text-ink-muted">{built}</p>
    </div>
  );

  const actions = (
    <>
      <Button size="sm" variant="ghost" onClick={onClose}>
        Cancel
      </Button>
      <Button size="sm" variant="primary" onClick={() => onUse(built)}>
        Use this vector
      </Button>
    </>
  );

  return { result, metrics, actions };
}

type CalculatorParts = ReturnType<typeof useCalculator>;

/** The calculator as it floats beside the rail: its title and score, the questions, the buttons. */
function Panel({ result, metrics, actions }: CalculatorParts) {
  return (
    <>
      <div className="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-line px-4">
        <h2 className="text-ui font-semibold">CVSS 3.1 calculator</h2>
        {result}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">{metrics}</div>
      <div className="flex shrink-0 items-center justify-end gap-2 border-t border-line px-4 py-2.5">
        {actions}
      </div>
    </>
  );
}

/** The calculator on its own, outside any popup: for a picture of it. */
export function CvssPanel(props: CalculatorProps) {
  return <Panel {...useCalculator(props)} />;
}

/**
 * Builds a CVSS 3.1 base vector from eight plain questions, showing the score
 * and its rating as the answers change. On a wide window it floats beside the
 * rail, level with `anchor`, so the finding stays in sight; on a narrow one it
 * is a dialog.
 */
export function CvssCalculator({
  anchor,
  ...props
}: CalculatorProps & {
  /** What it floats beside on a wide window: the rail's severity group. */
  anchor: RefObject<HTMLElement | null>;
}) {
  const { wide } = useRail();
  const parts = useCalculator(props);
  const { onClose } = props;

  if (!wide) {
    return (
      <Dialog
        open
        onClose={onClose}
        width={480}
        title={
          <span className="flex items-center justify-between gap-3">
            CVSS 3.1 calculator {parts.result}
          </span>
        }
        footer={parts.actions}
      >
        {parts.metrics}
      </Dialog>
    );
  }
  return (
    <Popover open onClose={onClose} anchor={anchor} label="CVSS 3.1 calculator" width={360}>
      <Panel {...parts} />
    </Popover>
  );
}
