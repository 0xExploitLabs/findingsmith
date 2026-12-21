import { X } from "lucide-react";
import {
  type ComponentProps,
  type ReactNode,
  type Ref,
  useEffect,
  useId,
  useRef,
  useSyncExternalStore,
} from "react";
import { cx, IconButton } from "./primitives";

const STORE_KEY = "debrief-rail";
/** Below this the rail is a sheet over the content, opened from the top bar. */
const RAIL_WIDE = "(min-width: 1100px)";

/**
 * Whether the details rail is out. One choice for every screen that has a
 * rail, remembered on a wide window. On a narrow one the rail is a sheet that
 * starts closed each time. `present` counts the rails on screen, so the
 * search palette offers the toggle only where it does something.
 */
interface RailState {
  readonly folded: boolean;
  readonly sheet: boolean;
  readonly present: number;
}
let state: RailState = { folded: read(), sheet: false, present: 0 };
const listeners = new Set<() => void>();

function read(): boolean {
  try {
    return localStorage.getItem(STORE_KEY) === "folded";
  } catch {
    return false;
  }
}

function update(patch: (s: RailState) => Partial<RailState>) {
  state = { ...state, ...patch(state) };
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function wideNow(): boolean {
  return typeof window !== "undefined" && window.matchMedia(RAIL_WIDE).matches;
}

/** Folds or unfolds the rail, or opens and closes the sheet on a narrow window. */
export function toggleRail(): void {
  if (!wideNow()) {
    update((s) => ({ sheet: !s.sheet }));
    return;
  }
  update((s) => ({ folded: !s.folded }));
  try {
    localStorage.setItem(STORE_KEY, state.folded ? "folded" : "open");
  } catch {
    // Storage blocked: the choice still holds for this visit.
  }
}

/** Brings the rail out, unfolded on a wide window or as the sheet on a narrow one. */
export function openRail(): void {
  if (wideNow() ? state.folded : !state.sheet) toggleRail();
}

function closeSheet(): void {
  update(() => ({ sheet: false }));
}

function useWide(): boolean {
  return useSyncExternalStore((cb) => {
    const query = window.matchMedia(RAIL_WIDE);
    query.addEventListener("change", cb);
    return () => query.removeEventListener("change", cb);
  }, wideNow);
}

/**
 * The rail's state, for the top bar's toggle and for `Rail` itself.
 * The shortcut, Ctrl/Cmd+., is handled by the workspace through `toggleRail`.
 */
export function useRail(): { open: boolean; wide: boolean; present: boolean; toggle: () => void } {
  const wide = useWide();
  const { folded, sheet, present } = useSyncExternalStore(subscribe, () => state);
  return { open: wide ? !folded : sheet, wide, present: present > 0, toggle: toggleRail };
}

/**
 * The right-hand rail: what describes the document on screen, beside it.
 * 304px wide, full height, its own scroll. Below 1100px it is a sheet over
 * the content, with a scrim, closed by Escape. Mount it once per screen,
 * after the screen's column; its open state comes from `useRail`.
 *
 * ```tsx
 * <div className="flex min-h-0 flex-1">
 *   <div className="flex min-w-0 flex-1 flex-col">
 *     <TopBar page="Report details" rail />
 *     ...
 *   </div>
 *   <Rail label="Details" header={<Tabs ... />}>
 *     <RailSection title="Engagement">...</RailSection>
 *   </Rail>
 * </div>
 * ```
 */
export function Rail({
  label,
  header,
  children,
}: {
  /** Names the rail for assistive technology, and heads it when there is no `header`. */
  label: string;
  /** What sits in the rail's 44px head, such as tabs. */
  header?: ReactNode;
  children: ReactNode;
}) {
  const { open, wide } = useRail();
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    update((s) => ({ present: s.present + 1 }));
    // Leaving the screen puts the sheet away with it.
    return () => update((s) => ({ present: s.present - 1, sheet: false }));
  }, []);

  // The sheet takes focus while it is out, and gives it back when it goes.
  useEffect(() => {
    if (wide || !open) return;
    const previous = document.activeElement as HTMLElement | null;
    requestAnimationFrame(() => panel.current?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) closeSheet();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, [wide, open]);

  if (!open) return null;
  const body = (
    <aside
      ref={panel}
      aria-label={label}
      tabIndex={-1}
      className={cx(
        "flex shrink-0 flex-col border-l border-line bg-bg outline-none animate-rail",
        wide
          ? "min-h-0 w-rail"
          : "fixed inset-y-0 right-0 z-40 w-[min(var(--spacing-rail),calc(100vw-3rem))] shadow-float",
      )}
    >
      <div className="flex h-topbar shrink-0 items-center gap-2 border-b border-line pl-4 pr-2">
        {header ?? <h2 className="flex-1 truncate text-ui font-semibold">{label}</h2>}
        {wide ? null : (
          <IconButton label={`Close ${label.toLowerCase()}`} onClick={closeSheet}>
            <X />
          </IconButton>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
    </aside>
  );
  return wide ? (
    body
  ) : (
    <>
      <button
        type="button"
        aria-label={`Close ${label.toLowerCase()}`}
        tabIndex={-1}
        onClick={closeSheet}
        className="fixed inset-0 z-40 cursor-default bg-scrim animate-scrim"
      />
      {body}
    </>
  );
}

/**
 * A group of the rail's properties, under a quiet title when it has one. It
 * does not fold: a rail is short enough to read whole. `action` sits at the
 * end of the title row: a count, an add button.
 *
 * ```tsx
 * <RailSection title="Engagement">
 *   <PropertyRow label="Client">Northwind Traders Ltd</PropertyRow>
 * </RailSection>
 * ```
 */
export function RailSection({
  title,
  action,
  className,
  ref,
  children,
}: {
  title?: string;
  action?: ReactNode;
  className?: string;
  ref?: Ref<HTMLElement>;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      ref={ref}
      aria-labelledby={title ? id : undefined}
      className={cx("border-b border-line px-4 py-3 last:border-b-0", className)}
    >
      {title ? (
        <div className="mb-1 flex h-6 items-center gap-2">
          <h3 id={id} className="min-w-0 flex-1 truncate text-small font-medium text-ink-faint">
            {title}
          </h3>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/**
 * The look of a property's value in a rail: plain text at the value column's
 * edge, a wash under the pointer, a field while it is edited. Text fields,
 * dates and menu triggers all wear it, so every value is changed by clicking it.
 */
export const propertyValue = cx(
  "-mx-2 block min-h-row w-[calc(100%+1rem)] min-w-0 rounded-control bg-transparent px-2 py-1 text-left text-ui text-ink outline-none transition-colors duration-(--dur-press)",
  "placeholder:text-ink-faint hover:bg-hover focus:bg-surface-1 focus:outline-1 focus:-outline-offset-1 focus:outline-line-hover focus-visible:outline-2 focus-visible:outline-accent",
);

/**
 * A property's value as the button that changes it, for a value chosen from a
 * menu: the value alone, with no chevron beside it.
 *
 * ```tsx
 * <Menu value={status} items={STATUSES} onSelect={setStatus}
 *   trigger={({ toggle, ref, open }) => (
 *     <PropertyButton ref={ref} open={open} onClick={toggle} aria-label={`Status: ${status}`}>
 *       <StatusLabel status={status} />
 *     </PropertyButton>
 *   )} />
 * ```
 */
export function PropertyButton({
  open,
  className,
  children,
  ...rest
}: ComponentProps<"button"> & { open: boolean }) {
  return (
    <button
      type="button"
      aria-haspopup="menu"
      aria-expanded={open}
      {...rest}
      className={cx(propertyValue, "truncate active:bg-press", open && "bg-hover", className)}
    >
      {children}
    </button>
  );
}
