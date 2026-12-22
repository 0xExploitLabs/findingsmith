import { useEffect, useMemo, useRef, useState } from "react";

/**
 * Which rows of a list are ticked. `shown` is the list as it stands on
 * screen, in its order: a range is what lies between two of its rows. Only a
 * row on screen holds a tick. One that a filter hides or a delete removes
 * lets go of it, and does not get it back when it returns.
 */
export function useSelection(shown: readonly string[]) {
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  /** The row ticked or cleared last: where a range starts. */
  const anchor = useRef<string | null>(null);

  useEffect(() => {
    setTicked((prev) => {
      const kept = shown.filter((id) => prev.has(id));
      return kept.length === prev.size ? prev : new Set(kept);
    });
  }, [shown]);

  // Until that has run, a tick on a row that just left does not count.
  const selected = useMemo(() => shown.filter((id) => ticked.has(id)), [shown, ticked]);

  return {
    selected,
    has: (id: string) => ticked.has(id),
    /** Ticks or clears a row; with `range`, every row from the last one touched to it. */
    toggle: (id: string, range: boolean) => {
      const from = range && anchor.current ? shown.indexOf(anchor.current) : -1;
      const to = shown.indexOf(id);
      const span = from < 0 ? [id] : shown.slice(Math.min(from, to), Math.max(from, to) + 1);
      anchor.current = id;
      setTicked((prev) => {
        const next = new Set(prev);
        for (const each of span) {
          if (prev.has(id)) next.delete(each);
          else next.add(each);
        }
        return next;
      });
    },
    /** Ticks every row shown, or clears them when they all are. */
    toggleAll: () => {
      anchor.current = null;
      setTicked(selected.length === shown.length ? new Set() : new Set(shown));
    },
    clear: () => {
      anchor.current = null;
      setTicked(new Set());
    },
  };
}

export type Selection = ReturnType<typeof useSelection>;
