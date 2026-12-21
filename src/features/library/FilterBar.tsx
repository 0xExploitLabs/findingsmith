import type { ReactNode } from "react";
import { LIBRARY_KINDS, type LibraryCategory, type LibraryKind } from "../../data/libraryEntry";
import { SEVERITIES } from "../../domain/types";
import { cx, Menu, SelectButton } from "../../ui/primitives";
import { Tabs } from "../../ui/Tabs";
import { type Filters, hasFilters, NO_FILTERS, SOURCES } from "./items";

/**
 * A tab per kind of test with its count, then the severity, category and
 * source filters, a way to clear them, and how many entries are shown.
 */
export function FilterBar({
  filters,
  onChange,
  counts,
  categories,
  ownCount,
  shown,
  total,
}: {
  filters: Filters;
  onChange: (patch: Partial<Filters>) => void;
  counts: Map<LibraryKind | "All", number>;
  /** The categories there are entries in, under the other filters. */
  categories: LibraryCategory[];
  ownCount: number;
  shown: number;
  total: number;
}): ReactNode {
  return (
    <>
      <div className="h-10 overflow-x-auto border-b border-line px-4 [scrollbar-width:none]">
        <Tabs
          id="library-kind"
          label="Kind of test"
          value={filters.kind}
          onChange={(kind) => onChange({ kind })}
          tabs={(["All", ...LIBRARY_KINDS] as const).map((k) => ({
            value: k,
            label: k,
            badge: (
              <span className="text-small font-normal tabular-nums text-ink-faint">
                {counts.get(k) ?? 0}
              </span>
            ),
          }))}
          className="w-max"
        />
      </div>
      <div className="flex h-10 items-center gap-0.5 overflow-x-auto border-b border-line px-2.5 [scrollbar-width:none]">
        <Menu
          value={filters.severity}
          items={(["Any", ...SEVERITIES] as const).map((s) => ({ value: s, label: s }))}
          onSelect={(severity) => onChange({ severity })}
          trigger={({ toggle, ref, open }) => (
            <SelectButton
              ref={ref}
              open={open}
              onClick={toggle}
              label={<FilterLabel name="Severity" value={filters.severity} />}
            />
          )}
        />
        <Menu
          value={filters.category}
          width={240}
          items={(["Any", ...categories] as const).map((c) => ({ value: c, label: c }))}
          onSelect={(category) => onChange({ category })}
          trigger={({ toggle, ref, open }) => (
            <SelectButton
              ref={ref}
              open={open}
              onClick={toggle}
              label={<FilterLabel name="Category" value={filters.category} />}
            />
          )}
        />
        <Menu
          value={filters.source}
          items={SOURCES.map((s) => ({
            value: s,
            label: s,
            detail: s === "Mine" ? String(ownCount) : undefined,
          }))}
          onSelect={(source) => onChange({ source })}
          trigger={({ toggle, ref, open }) => (
            <SelectButton
              ref={ref}
              open={open}
              onClick={toggle}
              label={<FilterLabel name="Source" value={filters.source} />}
            />
          )}
        />
        {hasFilters(filters) ? (
          <button
            type="button"
            onClick={() => onChange(NO_FILTERS)}
            className="h-control-sm shrink-0 rounded-control px-2 text-ui text-accent transition-colors duration-(--dur-press) hover:bg-hover"
          >
            Clear filters
          </button>
        ) : null}
        <p
          className="ml-auto shrink-0 pl-3 pr-1.5 text-small tabular-nums text-ink-faint"
          aria-live="polite"
        >
          {shown} of {total}
        </p>
      </div>
    </>
  );
}

/** A filter's name and value, the value in the accent once it narrows the list. */
function FilterLabel({ name, value }: { name: string; value: string }) {
  const set = value !== "Any" && value !== "All";
  return (
    <span className="whitespace-nowrap">
      <span className="text-ink-muted">{name}:</span>{" "}
      <span className={cx(set && "font-medium text-accent")}>{value}</span>
    </span>
  );
}
