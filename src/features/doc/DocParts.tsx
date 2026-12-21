import { Plus } from "lucide-react";
import { useEffect, useLayoutEffect, useRef } from "react";
import { Button, cx } from "../../ui/primitives";

/**
 * The document's title, at the page-title size: borderless and growing with
 * its text. Enter goes on to the write-up below it.
 */
export function Title({
  value,
  onChange,
  onEnter,
  focusWhenEmpty,
  placeholder,
  id,
}: {
  value: string;
  onChange: (value: string) => void;
  /** Enter in the title: the line break is not typed, this runs instead. */
  onEnter?: () => void;
  /** Focus the title when a document with this id opens and has no title yet. */
  focusWhenEmpty?: string;
  placeholder: string;
  id?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useAutoHeight(ref, value);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when a different document opens
  useEffect(() => {
    if (focusWhenEmpty !== undefined && !value) ref.current?.focus();
  }, [focusWhenEmpty]);
  return (
    <textarea
      ref={ref}
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\n/g, " "))}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !e.nativeEvent.isComposing) {
          e.preventDefault();
          onEnter?.();
        }
      }}
      placeholder={placeholder}
      rows={1}
      spellCheck={false}
      autoCorrect="off"
      aria-label="Title"
      className="block w-full resize-none overflow-hidden bg-transparent text-title text-pretty text-ink outline-none placeholder:text-ink-faint"
    />
  );
}

const proofing = { spellCheck: false, autoCorrect: "off", autoComplete: "off" } as const;

/**
 * The look of a value that is edited in place, as in the details rail: plain
 * text until hovered, a field while focused.
 */
export const inlineField = cx(
  "-mx-2 block min-h-row w-[calc(100%+1rem)] min-w-0 rounded-control bg-transparent px-2 py-1 text-ui text-ink outline-none transition-colors duration-(--dur-press)",
  "placeholder:text-ink-faint hover:bg-hover focus:bg-surface-1 focus:outline-1 focus:-outline-offset-1 focus:outline-line-hover focus-visible:outline-2 focus-visible:outline-accent",
);

/** Text that reads as plain text until hovered or focused, like a property value. */
export function InlineText({
  value,
  onChange,
  placeholder,
  multiline,
  mono,
  label,
  id,
  className,
  autoFocus,
  invalid,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  /** Wraps long text onto more lines instead of scrolling it. */
  multiline?: boolean;
  mono?: boolean;
  label: string;
  id?: string;
  className?: string;
  autoFocus?: boolean;
  invalid?: boolean;
}) {
  const area = useRef<HTMLTextAreaElement>(null);
  useAutoHeight(area, value);
  const cls = cx(
    inlineField,
    mono && "font-mono text-[12px] placeholder:font-mono",
    invalid && "text-danger",
    className,
  );
  return multiline ? (
    <textarea
      ref={area}
      id={id}
      rows={1}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={label}
      aria-invalid={invalid || undefined}
      // biome-ignore lint/a11y/noAutofocus: focuses a property the user just added
      autoFocus={autoFocus}
      {...proofing}
      className={cx(cls, "resize-none overflow-hidden")}
    />
  ) : (
    <input
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={label}
      aria-invalid={invalid || undefined}
      // biome-ignore lint/a11y/noAutofocus: focuses a property the user just added
      autoFocus={autoFocus}
      {...proofing}
      className={cls}
    />
  );
}

/**
 * A date, edited in place: the browser's own date field, so each part can be
 * typed or stepped with the arrow keys, and its picker opened from the icon.
 */
export function DateInput({
  value,
  onChange,
  label,
  id,
}: {
  /** ISO date, "2026-03-20", or "" when not set. */
  value: string;
  onChange: (value: string) => void;
  label: string;
  id?: string;
}) {
  return (
    <input
      type="date"
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={label}
      data-empty={value ? undefined : ""}
      className={cx(inlineField, "date-input tabular-nums")}
    />
  );
}

function useAutoHeight(ref: React.RefObject<HTMLTextAreaElement | null>, value: string) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-measure whenever the text changes
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
}

/** A quiet "+ thing" button that adds what it names, aligned with the text above it. */
export function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button
      size="sm"
      variant="ghost"
      icon={<Plus />}
      onClick={onClick}
      className="-ml-2.5 text-ink-faint"
    >
      {label}
    </Button>
  );
}

/**
 * Buttons for the usual sections a document does not have yet. Choosing one
 * appends its `##` heading and puts the cursor under it.
 */
export function AddSections({
  body,
  sections,
  onAdd,
}: {
  body: string;
  sections: string[];
  onAdd: (title: string) => void;
}) {
  const present = new Set(splitHeadings(body));
  const missing = sections.filter((s) => !present.has(s.toLowerCase()));
  if (missing.length === 0) return null;
  return (
    <div className="mt-6 flex flex-wrap items-center gap-x-3">
      {missing.map((title) => (
        <AddButton key={title} label={title} onClick={() => onAdd(title)} />
      ))}
    </div>
  );
}

/** The `##` headings in a document, including empty sections, lower-cased. */
function splitHeadings(body: string): string[] {
  // Empty sections are dropped by splitSections, so read the headings directly,
  // skipping fenced code.
  const heads: string[] = [];
  let fence: string | null = null;
  for (const line of body.split("\n")) {
    const f = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (f?.[1]) {
      if (!fence) fence = f[1][0] ?? null;
      else if (f[1][0] === fence) fence = null;
      continue;
    }
    if (!fence) {
      const h = /^##\s+(.+?)\s*#*\s*$/.exec(line);
      if (h?.[1]) heads.push(h[1].toLowerCase());
    }
  }
  return heads;
}
