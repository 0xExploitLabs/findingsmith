import {
  Check,
  ChevronDown,
  CircleCheck,
  CircleDashed,
  CircleDot,
  CircleDotDashed,
  CircleMinus,
  FileCheck,
  type LucideIcon,
  Minus,
  X,
} from "lucide-react";
import {
  type ComponentProps,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import type { FindingStatus, Severity } from "../domain/types";
import { useAnchoredPosition } from "./anchor";
import { useKeys } from "./platform";
import { useTooltip } from "./Tooltip";

/*
 * The building blocks of every screen inside a project, styled to the tokens
 * in src/styles/tokens.css (see docs/specs/revamp/01-design-system.md). Extend
 * a primitive here rather than restyle it on one screen.
 *
 * Elsewhere in src/ui: `Tooltip` and `useTooltip` (Tooltip.tsx), `Rail`,
 * `RailSection` and `useRail` (Rail.tsx), `Tabs` and `TabPanel` (Tabs.tsx).
 */

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

type Variant = "primary" | "secondary" | "ghost" | "danger";

function buttonClass(variant: Variant, size: "sm" | "md", className?: string): string {
  return cx(
    "inline-flex select-none items-center justify-center gap-1.5 whitespace-nowrap rounded-control text-ui font-medium transition-[background-color,border-color,color,scale] duration-(--dur-press) ease-(--ease-enter) enabled:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55 [&_svg]:size-4 [&_svg]:shrink-0",
    size === "sm" ? "h-control-sm px-2.5" : "h-control px-3",
    variant === "primary" && "bg-accent text-ink-inverse hover:bg-accent-deep disabled:bg-accent",
    variant === "secondary" &&
      "border border-line-strong bg-surface-1 text-ink hover:border-line-hover hover:bg-hover disabled:border-line-strong disabled:bg-surface-1",
    variant === "ghost" && "text-ink-muted hover:bg-hover hover:text-ink disabled:bg-transparent",
    variant === "danger" &&
      "border border-danger-line bg-danger-soft text-danger hover:bg-danger-soft-hover",
    className,
  );
}

/**
 * Primary is the accent fill, for the one main action on a screen; secondary
 * has a border; ghost has none until hovered. `sm` is 28px tall, `md` 32px.
 *
 * ```tsx
 * <Button variant="primary" icon={<Download />}>Download PDF</Button>
 * ```
 */
export function Button({
  variant = "secondary",
  size = "md",
  icon,
  className,
  children,
  ...rest
}: ComponentProps<"button"> & {
  variant?: Variant;
  size?: "sm" | "md";
  icon?: ReactNode;
}) {
  return (
    <button type="button" {...rest} className={buttonClass(variant, size, className)}>
      {icon}
      {children}
    </button>
  );
}

/**
 * A link that looks like a `Button`, for an action that goes somewhere.
 *
 * ```tsx
 * <LinkButton href={href({ name: "project", projectId, view: "report" })}>Preview and export</LinkButton>
 * ```
 */
export function LinkButton({
  variant = "secondary",
  size = "md",
  icon,
  className,
  children,
  ...rest
}: ComponentProps<"a"> & {
  variant?: Variant;
  size?: "sm" | "md";
  icon?: ReactNode;
}) {
  return (
    <a {...rest} className={buttonClass(variant, size, className)}>
      {icon}
      {children}
    </a>
  );
}

/**
 * A button that is only an icon. Its label is its accessible name and shows
 * as a tooltip, with the shortcut when it has one. 28px by default.
 *
 * ```tsx
 * <IconButton label="Fold sidebar" shortcut={`${MOD_KEY} \\`} onClick={fold}>
 *   <PanelLeftClose />
 * </IconButton>
 * ```
 */
export function IconButton({
  label,
  shortcut,
  tooltipSide,
  className,
  children,
  ref,
  ...rest
}: ComponentProps<"button"> & {
  label: string;
  /** Shown in the tooltip, as it is written: "Ctrl \\". */
  shortcut?: string;
  tooltipSide?: "bottom" | "top" | "right";
}) {
  const { anchor, tooltip } = useTooltip<HTMLButtonElement>(label, {
    shortcut,
    side: tooltipSide,
    ref,
  });
  const keys = useKeys(shortcut);
  return (
    <button
      type="button"
      aria-label={label}
      aria-keyshortcuts={keys ? ariaShortcut(keys) : undefined}
      {...rest}
      {...anchor}
      onPointerDown={(e) => {
        anchor.onPointerDown();
        rest.onPointerDown?.(e);
      }}
      className={cx(
        "inline-flex size-control-sm shrink-0 items-center justify-center rounded-control text-ink-muted transition-[background-color,color,scale] duration-(--dur-press) ease-(--ease-enter) enabled:hover:bg-hover enabled:hover:text-ink enabled:active:scale-95 enabled:active:bg-press disabled:cursor-not-allowed disabled:opacity-40 [&_svg]:size-4",
        className,
      )}
    >
      {children}
      {tooltip}
    </button>
  );
}

/** "Ctrl Alt L" as aria-keyshortcuts writes it: "Control+Alt+L". */
function ariaShortcut(shortcut: string): string {
  return shortcut
    .split(" ")
    .map((k) => ({ Ctrl: "Control", "⌘": "Meta", "↑": "ArrowUp", "↓": "ArrowDown" })[k] ?? k)
    .join("+");
}

/** Text inputs never spell-check: reports are full of hostnames, payloads and non-English words. */
const noProofing = {
  spellCheck: false,
  autoCorrect: "off",
  autoCapitalize: "off",
  autoComplete: "off",
} as const;

export function TextInput({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...noProofing}
      {...rest}
      className={cx(
        "h-control w-full rounded-control border border-line-strong bg-surface-1 px-2.5 text-ui text-ink transition-colors duration-(--dur-press) placeholder:text-ink-faint hover:border-line-hover focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-55",
        className,
      )}
    />
  );
}

/**
 * A tick box. `indeterminate` is the one for a whole list of which only some
 * rows are ticked. It has no label of its own: name it with `aria-label`, or
 * put it in a `<label>`.
 *
 * ```tsx
 * <Checkbox checked={ticked} onChange={toggle} aria-label="Select F-001" />
 * ```
 */
export function Checkbox({
  indeterminate = false,
  className,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { indeterminate?: boolean }) {
  const box = useRef<HTMLInputElement>(null);
  // The browser has no attribute for it: it is set on the element.
  useEffect(() => {
    if (box.current) box.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return (
    <span className={cx("relative inline-flex size-4 shrink-0", className)}>
      <input
        ref={box}
        type="checkbox"
        {...rest}
        className="peer size-4 cursor-pointer appearance-none rounded-[4px] border border-line-hover bg-surface-1 transition-colors duration-(--dur-press) checked:border-accent checked:bg-accent indeterminate:border-accent indeterminate:bg-accent hover:border-ink-faint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      />
      <Check
        aria-hidden="true"
        strokeWidth={3}
        className="pointer-events-none absolute inset-0 m-auto size-3 text-ink-inverse opacity-0 peer-checked:opacity-100 peer-indeterminate:opacity-0"
      />
      <Minus
        aria-hidden="true"
        strokeWidth={3}
        className="pointer-events-none absolute inset-0 m-auto size-3 text-ink-inverse opacity-0 peer-indeterminate:opacity-100"
      />
    </span>
  );
}

export function TextArea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...noProofing}
      {...rest}
      className={cx(
        "w-full resize-y rounded-control border border-line-strong bg-surface-1 px-2.5 py-1.5 text-ui text-ink transition-colors duration-(--dur-press) placeholder:text-ink-faint hover:border-line-hover focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-55",
        className,
      )}
    />
  );
}

/**
 * A labelled control: the label above, a hint below.
 *
 * ```tsx
 * <Field label="Prepared by">{(id) => <TextInput id={id} placeholder="Kestrel Security" />}</Field>
 * ```
 */
export function Field({
  label,
  optional,
  hint,
  children,
  className,
}: {
  label: string;
  /**
   * Says "optional" beside the label. In a form that mixes the two, the
   * optional fields are the ones marked: a field with no mark is needed.
   */
  optional?: boolean;
  hint?: ReactNode;
  /** `describedBy` names the field's notes: pass it on as `aria-describedby`. */
  children: (id: string, describedBy: string | undefined) => ReactNode;
  className?: string;
}) {
  const id = useId();
  const optionalId = optional ? `${id}-optional` : null;
  const hintId = hint ? `${id}-hint` : null;
  const describedBy = [optionalId, hintId].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      <div className="flex items-baseline gap-1.5">
        <label htmlFor={id} className="text-small font-medium text-ink-muted">
          {label}
        </label>
        {/* Beside the label, not in it: the field keeps its name. */}
        {optionalId ? (
          <span id={optionalId} className="text-small text-ink-faint">
            optional
          </span>
        ) : null}
      </div>
      {children(id, describedBy)}
      {hintId ? (
        <p id={hintId} className="text-small text-ink-faint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export const SEVERITY_CLASS: Record<Severity, { text: string; dot: string; soft: string }> = {
  Critical: {
    text: "text-sev-critical",
    dot: "bg-sev-critical",
    soft: "bg-[rgb(var(--sev-critical)/0.12)] border-[rgb(var(--sev-critical)/0.3)]",
  },
  High: {
    text: "text-sev-high",
    dot: "bg-sev-high",
    soft: "bg-[rgb(var(--sev-high)/0.12)] border-[rgb(var(--sev-high)/0.3)]",
  },
  Medium: {
    text: "text-sev-medium",
    dot: "bg-sev-medium",
    soft: "bg-[rgb(var(--sev-medium)/0.12)] border-[rgb(var(--sev-medium)/0.3)]",
  },
  Low: {
    text: "text-sev-low",
    dot: "bg-sev-low",
    soft: "bg-[rgb(var(--sev-low)/0.12)] border-[rgb(var(--sev-low)/0.3)]",
  },
  Info: {
    text: "text-sev-info",
    dot: "bg-sev-info",
    soft: "bg-[rgb(var(--sev-info)/0.12)] border-[rgb(var(--sev-info)/0.3)]",
  },
};

/**
 * Severity where it is the subject, such as a finding's own rating: a soft
 * badge in its colour, with the word.
 */
export function SeverityBadge({ severity, className }: { severity: Severity; className?: string }) {
  const c = SEVERITY_CLASS[severity];
  return (
    <span
      className={cx(
        "inline-flex h-6 items-center rounded-control border px-2 text-small font-semibold",
        c.soft,
        c.text,
        className,
      )}
    >
      {severity}
    </span>
  );
}

/**
 * Severity in a list: a filled dot and the word, never the colour alone.
 * `bare` leaves the word out, for a row that names the severity elsewhere
 * (in its accessible name, or a tooltip).
 *
 * ```tsx
 * <SeverityLabel severity="High" />
 * ```
 */
export function SeverityLabel({
  severity,
  bare,
  className,
}: {
  severity: Severity;
  bare?: boolean;
  className?: string;
}) {
  return (
    <span className={cx("inline-flex min-w-0 items-center gap-1.5", className)}>
      <span
        aria-hidden="true"
        className={cx("size-2 shrink-0 rounded-full", SEVERITY_CLASS[severity].dot)}
      />
      {bare ? null : <span className="truncate">{severity}</span>}
    </span>
  );
}

/**
 * The mark of a finding or a report that lacks nothing. A page with a tick,
 * so it reads apart from the circle-tick of the status "Fixed" and the plain
 * tick of "Saved" and of a ticked-off line.
 */
export const ReadyIcon: LucideIcon = FileCheck;

/** Each status's icon: a status is always an icon and its word. */
export const STATUS_ICON: Record<FindingStatus, LucideIcon> = {
  Open: CircleDot,
  "Partially fixed": CircleDotDashed,
  Fixed: CircleCheck,
  "Risk accepted": CircleMinus,
  "Not retested": CircleDashed,
};

/**
 * A finding's status as an icon and its word, in the muted ink.
 *
 * ```tsx
 * <StatusLabel status="Fixed" />
 * ```
 */
export function StatusLabel({ status, className }: { status: FindingStatus; className?: string }) {
  const Icon = STATUS_ICON[status];
  return (
    <span className={cx("inline-flex min-w-0 items-center gap-1.5 text-ink-muted", className)}>
      <Icon aria-hidden="true" className="size-3.5 shrink-0" />
      <span className="truncate">{status}</span>
    </span>
  );
}

type Tone = "neutral" | "accent" | "ok" | "warn" | "danger";

const TONE: Record<Tone, string> = {
  neutral: "bg-surface-3 text-ink-muted",
  accent: "bg-[rgb(var(--brand-accent)/0.14)] text-accent",
  ok: "bg-ok-soft text-ok",
  warn: "bg-warn-soft text-warn",
  danger: "bg-danger-soft text-danger",
};

/**
 * A small count or state beside a label: "2" checks to review, "Ready".
 *
 * ```tsx
 * <Badge tone="warn">2</Badge>
 * ```
 */
export function Badge({
  tone = "neutral",
  className,
  children,
}: {
  tone?: Tone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cx(
        "inline-flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-[4px] px-1.5 text-[11px] font-semibold tabular-nums",
        TONE[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/**
 * A label and its value on one 28px line, as in a details rail. Long values
 * wrap under their own start, never under the label. The label column is 96px
 * wide; a list with short labels narrows it by setting `--property-label`.
 *
 * ```tsx
 * <PropertyRow label="Status">
 *   <StatusLabel status="Open" />
 * </PropertyRow>
 * ```
 */
export function PropertyRow({
  label,
  htmlFor,
  className,
  children,
}: {
  label: string;
  /** The id of the control the value holds, so the label focuses it. */
  htmlFor?: string;
  className?: string;
  children: ReactNode;
}) {
  const Label = htmlFor ? "label" : "span";
  return (
    <div
      className={cx(
        "grid grid-cols-[var(--property-label,96px)_minmax(0,1fr)] items-start gap-2",
        className,
      )}
    >
      <Label htmlFor={htmlFor} className="flex h-row items-center truncate text-ui text-ink-muted">
        {label}
      </Label>
      <div className="flex min-h-row min-w-0 items-center text-ui text-ink">{children}</div>
    </div>
  );
}

/**
 * What a place shows before it holds anything: one line that says so, an
 * optional sentence, and the actions that fill it. No illustration.
 *
 * ```tsx
 * <EmptyState title="No findings yet" actions={<Button size="sm">Blank finding</Button>} />
 * ```
 */
export function EmptyState({
  title,
  children,
  actions,
  className,
}: {
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("flex flex-col items-start gap-1", className)}>
      <p className="text-ui font-medium text-ink">{title}</p>
      {children ? <div className="text-ui text-ink-muted">{children}</div> : null}
      {actions ? <div className="mt-2 flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export interface MenuItem<T extends string> {
  value: T;
  label: ReactNode;
  hint?: ReactNode;
  /** A quiet note at the end of the row, such as an example value. */
  detail?: ReactNode;
  icon?: ReactNode;
  danger?: boolean;
}

/**
 * A dropdown menu rendered in a portal so it is never clipped by a scrolling
 * parent. Given `values`, it is a list to tick several entries in: it stays
 * open while picking, and `onSelect` toggles the entry. It grows from the
 * corner nearest its trigger.
 *
 * ```tsx
 * <Menu
 *   align="end"
 *   items={[{ value: "delete", label: "Delete finding", icon: <Trash2 />, danger: true }]}
 *   onSelect={remove}
 *   trigger={({ toggle, ref, open }) => (
 *     <IconButton ref={ref} label="Finding actions" onClick={toggle} aria-expanded={open}>
 *       <MoreHorizontal />
 *     </IconButton>
 *   )}
 * />
 * ```
 */
export function Menu<T extends string>({
  trigger,
  items,
  value,
  values,
  onSelect,
  align = "start",
  heading,
  width = 220,
}: {
  trigger: (props: {
    open: boolean;
    toggle: () => void;
    ref: React.RefObject<HTMLButtonElement | null>;
  }) => ReactNode;
  items: MenuItem<T>[];
  value?: T;
  values?: T[];
  onSelect: (value: T) => void;
  align?: "start" | "end";
  heading?: string;
  width?: number;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const anchor = useRef<HTMLButtonElement | null>(null);
  const panel = useRef<HTMLDivElement | null>(null);
  const pos = useAnchoredPosition(open, anchor, align, width);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !anchor.current?.contains(t)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    requestAnimationFrame(() => panel.current?.focus());
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  // The highlight starts on the current entry as the menu opens, and from then
  // on only the keys and the pointer move it: the page redrawing behind an open
  // menu, as it does when an edit is saved, leaves it where it is.
  const toggle = () => {
    if (!open) {
      setActive(
        Math.max(
          0,
          items.findIndex((i) => i.value === (value ?? values?.[0])),
        ),
      );
    }
    setOpen(!open);
  };

  const choose = (v: T) => {
    // Focus goes back to the trigger first, so an entry may move it on.
    if (!values) {
      setOpen(false);
      anchor.current?.focus();
    }
    onSelect(v);
  };
  const checked = (v: T) => (values ? values.includes(v) : value === v);

  return (
    <>
      {trigger({ open, toggle, ref: anchor })}
      {open
        ? createPortal(
            // biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useAriaPropsSupportedByRole: the role is a menu, or a listbox when `values` is given
            <div
              ref={panel}
              role={values ? "listbox" : "menu"}
              aria-multiselectable={values ? true : undefined}
              tabIndex={-1}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  // The menu closes; a dialog or drawer around its trigger stays.
                  e.preventDefault();
                  e.stopPropagation();
                  setOpen(false);
                  anchor.current?.focus();
                } else if (e.key === "Tab") {
                  setOpen(false);
                } else if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActive((a) => (a + 1) % items.length);
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActive((a) => (a - 1 + items.length) % items.length);
                } else if (e.key === "Home" || e.key === "End") {
                  e.preventDefault();
                  setActive(e.key === "Home" ? 0 : items.length - 1);
                } else if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  const item = items[active];
                  if (item) choose(item.value);
                }
              }}
              style={{
                position: "fixed",
                top: pos.top,
                bottom: pos.bottom,
                left: pos.left,
                width,
                maxHeight: pos.maxHeight,
                transformOrigin: pos.origin,
              }}
              className="z-[200] overflow-y-auto rounded-card border border-line-strong bg-surface-1 p-1 shadow-float outline-none animate-menu"
            >
              {heading ? (
                <div className="px-2 pb-1 pt-1 text-small font-medium text-ink-faint">
                  {heading}
                </div>
              ) : null}
              {items.map((item, i) => (
                <button
                  type="button"
                  // A menu that holds a choice says which entry is the current one.
                  {...(values
                    ? { role: "option", "aria-selected": checked(item.value) }
                    : value === undefined
                      ? { role: "menuitem" }
                      : { role: "menuitemradio", "aria-checked": value === item.value })}
                  key={item.value}
                  tabIndex={-1}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => choose(item.value)}
                  className={cx(
                    "flex min-h-row w-full items-center gap-2 rounded-[4px] px-2 py-1 text-left text-ui [&_svg]:size-4 [&_svg]:shrink-0",
                    i === active && "bg-hover",
                    item.danger ? "text-danger" : "text-ink",
                  )}
                >
                  {item.icon ? (
                    <span className={cx("flex", !item.danger && "text-ink-muted")}>
                      {item.icon}
                    </span>
                  ) : null}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{item.label}</span>
                    {item.hint ? (
                      <span className="block text-small text-ink-faint">{item.hint}</span>
                    ) : null}
                  </span>
                  {item.detail ? (
                    <span className="max-w-[60%] shrink-0 truncate text-small text-ink-faint">
                      {item.detail}
                    </span>
                  ) : null}
                  {checked(item.value) ? <Check className="!size-3.5 text-accent" /> : null}
                </button>
              ))}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

/**
 * The trigger of a menu that holds a choice: the current value and a chevron.
 *
 * ```tsx
 * <Menu value={sort} items={SORTS} onSelect={setSort}
 *   trigger={({ toggle, ref, open }) => (
 *     <SelectButton ref={ref} open={open} onClick={toggle} label="By severity" />
 *   )} />
 * ```
 */
export function SelectButton({
  label,
  open,
  field,
  className,
  ...rest
}: ComponentProps<"button"> & {
  label: ReactNode;
  open: boolean;
  /** Bordered and full width, as a form field beside a `TextInput`. */
  field?: boolean;
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      {...rest}
      className={cx(
        "inline-flex items-center gap-1 rounded-control text-ui text-ink transition-colors duration-(--dur-press)",
        field
          ? "h-control w-full justify-between border border-line-strong bg-surface-1 px-2.5 hover:border-line-hover focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-accent"
          : "h-control-sm px-2 hover:bg-hover",
        open && (field ? "border-line-hover" : "bg-hover"),
        className,
      )}
    >
      {label}
      <ChevronDown className="size-3.5 text-ink-faint" />
    </button>
  );
}

/**
 * A modal dialog: it fades and rises into place, holds focus, and closes on
 * Escape or a click outside.
 *
 * ```tsx
 * <Dialog open onClose={close} title="Delete this finding?" footer={<Button>Delete</Button>}>
 *   It will be removed from the project.
 * </Dialog>
 * ```
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  width = 560,
  bare,
  label,
  palette,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
  bare?: boolean;
  /** What a bare dialog is, said aloud: it draws its own head, so it has no title to be named by. */
  label?: string;
  /**
   * A search palette: pinned near the top, since it grows downwards as results
   * change, and shown without motion, since it is summoned from the keyboard
   * many times a day.
   */
  palette?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) {
        e.stopPropagation();
        onCloseRef.current();
      }
      if (e.key === "Tab" && panel.current) {
        const focusable = panel.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input, textarea, select, [tabindex]:not([tabindex="-1"]), .cm-content',
        );
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (!first || !last) return;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    // The page behind a modal is taken out of the tab order and the accessibility tree.
    const root = document.getElementById("root");
    root?.setAttribute("inert", "");
    requestAnimationFrame(() => {
      const target = panel.current?.querySelector<HTMLElement>("[data-autofocus]") ?? panel.current;
      target?.focus();
    });
    return () => {
      document.removeEventListener("keydown", onKey);
      root?.removeAttribute("inert");
      previous?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  return createPortal(
    <div
      className={cx(
        "fixed inset-0 z-[150] flex justify-center p-4 sm:p-8",
        palette ? "items-start pt-[12vh]" : "items-center",
      )}
    >
      <button
        type="button"
        aria-label="Close dialog"
        tabIndex={-1}
        onClick={onClose}
        className={cx("absolute inset-0 cursor-default bg-scrim", !palette && "animate-scrim")}
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={bare ? label : undefined}
        aria-labelledby={bare ? undefined : titleId}
        aria-describedby={!bare && description ? descriptionId : undefined}
        tabIndex={-1}
        style={{ maxWidth: width }}
        className={cx(
          "relative flex max-h-full w-full flex-col overflow-hidden rounded-dialog border border-line-strong bg-surface-1 shadow-float outline-none",
          !palette && "animate-dialog",
        )}
      >
        {bare ? (
          children
        ) : (
          <>
            <div className="flex items-start gap-4 px-5 pb-3 pt-4">
              <div className="min-w-0 flex-1">
                <h2 id={titleId} className="text-[15px] font-semibold leading-6">
                  {title}
                </h2>
                {description ? (
                  <p id={descriptionId} className="mt-0.5 text-ui text-ink-muted">
                    {description}
                  </p>
                ) : null}
              </div>
              <IconButton label="Close" onClick={onClose} className="-mr-1.5">
                <X />
              </IconButton>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">{children}</div>
            {footer ? (
              <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-3">
                {footer}
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}

/**
 * A panel that floats beside what it belongs to, without a scrim: the page
 * behind stays in sight and keeps updating. It sits to the left of `anchor`,
 * level with its top, grows from that corner, takes focus while open and
 * closes on Escape or a click outside. For the same content on a narrow
 * window, use a `Dialog`.
 *
 * ```tsx
 * <Popover open onClose={close} anchor={section} label="CVSS 3.1 calculator" width={360}>
 *   ...
 * </Popover>
 * ```
 */
export function Popover({
  open,
  onClose,
  anchor,
  label,
  width,
  children,
}: {
  open: boolean;
  onClose: () => void;
  anchor: React.RefObject<HTMLElement | null>;
  /** Names the panel for assistive technology. */
  label: string;
  width: number;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [pos, setPos] = useState<{ top: number; right: number; maxHeight: number } | null>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = anchor.current?.getBoundingClientRect();
      const height = panel.current?.offsetHeight ?? 0;
      if (!r) return;
      const maxHeight = window.innerHeight - 16;
      setPos({
        top: Math.max(8, Math.min(r.top, window.innerHeight - Math.min(height, maxHeight) - 8)),
        right: Math.max(8, window.innerWidth - r.left + 8),
        maxHeight,
      });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open, anchor]);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) {
        e.preventDefault();
        onCloseRef.current();
      }
    };
    const onDown = (e: MouseEvent) => {
      if (!panel.current?.contains(e.target as Node)) onCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    requestAnimationFrame(() => {
      const target = panel.current?.querySelector<HTMLElement>("[data-autofocus]") ?? panel.current;
      target?.focus();
    });
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
      if (previous?.isConnected) previous.focus();
    };
  }, [open]);

  if (!open) return null;
  return createPortal(
    <div
      ref={panel}
      role="dialog"
      aria-label={label}
      tabIndex={-1}
      style={{
        position: "fixed",
        top: pos?.top ?? 0,
        right: pos?.right ?? 0,
        width,
        maxHeight: pos?.maxHeight,
        visibility: pos ? undefined : "hidden",
        transformOrigin: "top right",
      }}
      className="z-[150] flex flex-col overflow-hidden rounded-card border border-line-strong bg-surface-1 shadow-float outline-none animate-menu"
    >
      {children}
    </div>,
    document.body,
  );
}

/** A key, as in a shortcut: <Kbd>Ctrl K</Kbd>. */
export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  const keys = useKeys(typeof children === "string" ? children : undefined);
  return (
    <kbd
      className={cx(
        "inline-flex h-[18px] items-center rounded-[4px] border border-line px-1 font-mono text-[11px] leading-none text-ink-faint",
        className,
      )}
    >
      {keys ?? children}
    </kbd>
  );
}
