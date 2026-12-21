import { useLayoutEffect, useRef, useState } from "react";
import { fieldId } from "../../state/focus";
import { cx } from "../../ui/primitives";
import { propertyValue } from "../../ui/Rail";
import { AddButton } from "../doc/DocParts";

// Short enough to stand on one line of the rail.
const EXAMPLES = ["https://app.example.com", "10.0.4.12:445", "Password reset"];

/**
 * The affected assets, one line each: Enter adds a line after the current
 * one, Backspace on an empty line removes it, and pasting several lines adds
 * them all. An empty list shows one empty line to type into.
 */
export function AssetList({
  assets,
  onChange,
}: {
  assets: string[];
  onChange: (assets: string[]) => void;
}) {
  const lines = assets.length > 0 ? assets : [""];
  const inputs = useRef<(HTMLTextAreaElement | null)[]>([]);
  // The line to focus once the list has rendered, and where to put the caret.
  const [focus, setFocus] = useState<{ index: number; caret: number } | null>(null);

  // A long URL wraps rather than hide its end: each line is as tall as its text.
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-measure whenever the lines change
  useLayoutEffect(() => {
    for (const el of inputs.current) {
      if (!el) continue;
      el.style.height = "0px";
      el.style.height = `${el.scrollHeight}px`;
    }
  }, [assets]);

  useLayoutEffect(() => {
    if (!focus) return;
    const input = inputs.current[focus.index];
    input?.focus();
    input?.setSelectionRange(focus.caret, focus.caret);
    setFocus(null);
  }, [focus]);

  const replace = (index: number, inserted: string[], removed = 1) =>
    onChange([...lines.slice(0, index), ...inserted, ...lines.slice(index + removed)]);

  return (
    <div className="min-w-0 flex-1">
      <ul className="min-w-0">
        {lines.map((line, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: lines are free text and may repeat; focus is moved by index
          <li key={i}>
            <textarea
              id={i === 0 ? fieldId("assets") : undefined}
              rows={1}
              ref={(el) => {
                inputs.current[i] = el;
              }}
              value={line}
              aria-label={`Affected asset ${i + 1}`}
              placeholder={EXAMPLES[Math.min(i, EXAMPLES.length - 1)]}
              spellCheck={false}
              autoCorrect="off"
              autoComplete="off"
              onChange={(e) => replace(i, [e.target.value.replace(/\r?\n/g, " ")])}
              onKeyDown={(e) => {
                const el = e.currentTarget;
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  const at = el.selectionStart ?? line.length;
                  replace(i, [line.slice(0, at), line.slice(at)]);
                  setFocus({ index: i + 1, caret: 0 });
                } else if (e.key === "Backspace" && line === "" && lines.length > 1) {
                  e.preventDefault();
                  replace(i, []);
                  const prev = Math.max(0, i - 1);
                  setFocus({ index: prev, caret: i === 0 ? 0 : (lines[prev] ?? "").length });
                }
              }}
              onPaste={(e) => {
                const pasted = e.clipboardData.getData("text/plain").split(/\r?\n/);
                if (pasted.length < 2) return;
                e.preventDefault();
                const el = e.currentTarget;
                const before = line.slice(0, el.selectionStart ?? line.length);
                const after = line.slice(el.selectionEnd ?? line.length);
                const added = pasted.map((p) => p.trim()).filter(Boolean);
                if (added.length === 0) return;
                const last = added.length - 1;
                const next = added.map((p, n) => (n === 0 ? before + p : p));
                next[last] = `${next[last]}${after}`;
                replace(i, next);
                setFocus({ index: i + last, caret: (next[last] ?? "").length - after.length });
              }}
              className={cx(
                propertyValue,
                // A URL breaks at its slashes, and inside a word only when it must.
                "resize-none overflow-hidden font-mono text-[12px] [overflow-wrap:anywhere]",
              )}
            />
          </li>
        ))}
      </ul>
      {lines[lines.length - 1]?.trim() ? (
        <AddButton
          label="Add asset"
          onClick={() => {
            onChange([...lines, ""]);
            setFocus({ index: lines.length, caret: 0 });
          }}
        />
      ) : null}
    </div>
  );
}
