import type { KeyboardEvent, ReactNode } from "react";
import { cx } from "./primitives";

export interface Tab<T extends string> {
  value: T;
  label: string;
  /** A count or a dot after the label, such as `<Badge tone="warn">3</Badge>`. */
  badge?: ReactNode;
}

/**
 * A row of tabs, as in the rail's head: the arrow keys, Home and End move
 * between them and show each one. Pair each tab with a `TabPanel` of the same
 * `id` and value.
 *
 * ```tsx
 * <Tabs id="rail" label="Details" tabs={[{ value: "details", label: "Details" }, { value: "notes", label: "Notes" }]}
 *   value={tab} onChange={setTab} />
 * <TabPanel id="rail" value="details" current={tab}>...</TabPanel>
 * ```
 */
export function Tabs<T extends string>({
  id,
  label,
  tabs,
  value,
  onChange,
  className,
}: {
  id: string;
  label: string;
  tabs: Tab<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = tabs.findIndex((t) => t.value === value);
    const next =
      e.key === "ArrowRight"
        ? (at + 1) % tabs.length
        : e.key === "ArrowLeft"
          ? (at - 1 + tabs.length) % tabs.length
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? tabs.length - 1
              : -1;
    const tab = tabs[next];
    if (!tab) return;
    e.preventDefault();
    onChange(tab.value);
    document.getElementById(`${id}-tab-${tab.value}`)?.focus();
  };
  return (
    <div
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cx("flex h-full items-stretch gap-4", className)}
    >
      {tabs.map((t) => {
        const selected = t.value === value;
        return (
          <button
            key={t.value}
            type="button"
            role="tab"
            id={`${id}-tab-${t.value}`}
            aria-selected={selected}
            aria-controls={`${id}-panel-${t.value}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(t.value)}
            className={cx(
              "relative flex items-center gap-1.5 text-ui font-medium transition-colors duration-(--dur-press)",
              "after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-full",
              selected ? "text-ink after:bg-accent" : "text-ink-muted hover:text-ink",
            )}
          >
            {t.label}
            {t.badge}
          </button>
        );
      })}
    </div>
  );
}

/** The content of one tab; rendered only while its tab is chosen. */
export function TabPanel<T extends string>({
  id,
  value,
  current,
  className,
  children,
}: {
  id: string;
  value: T;
  current: T;
  className?: string;
  children: ReactNode;
}) {
  if (value !== current) return null;
  return (
    <div
      role="tabpanel"
      id={`${id}-panel-${value}`}
      aria-labelledby={`${id}-tab-${value}`}
      className={className}
    >
      {children}
    </div>
  );
}
