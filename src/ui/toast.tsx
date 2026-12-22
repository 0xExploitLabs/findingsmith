import { CircleAlert, CircleCheck } from "lucide-react";
import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useAttached } from "../state/landing";
import { cx } from "./primitives";

interface Toast {
  id: number;
  message: string;
  tone: "ok" | "error";
  action?: ToastAction;
  leaving?: boolean;
}

/** A way to follow up on what the toast reports, such as "Open library". */
export interface ToastAction {
  label: string;
  run: () => void;
  /** Called when the toast goes with the action not taken: it ran out, was pushed out or was taken away. */
  missed?: () => void;
}

let toasts: Toast[] = [];
let next = 1;
const listeners = new Set<() => void>();
const emit = () => {
  for (const l of listeners) l();
};

/** Takes a toast off the page. Its action is told when it was not taken. */
function remove(id: number, taken = false): void {
  const gone = toasts.find((t) => t.id === id);
  if (!gone) return;
  toasts = toasts.filter((t) => t !== gone);
  emit();
  if (!taken) gone.action?.missed?.();
}

/** Shows a toast, and returns the way to take it away before its time. */
export function toast(
  message: string,
  tone: Toast["tone"] = "ok",
  action?: ToastAction,
): () => void {
  const id = next++;
  // Three at most: a burst of actions should not bury the page under its receipts.
  for (const old of toasts.slice(0, -2)) remove(old.id);
  toasts = [...toasts, { id, message, tone, action }];
  emit();
  setTimeout(
    () => {
      toasts = toasts.map((t) => (t.id === id ? { ...t, leaving: true } : t));
      emit();
      // Gone once its exit has played: the same length as --dur-micro.
      setTimeout(() => remove(id), 120);
    },
    // One with an action stays long enough to reach it.
    tone === "error" || action ? 6000 : 3200,
  );
  return () => remove(id);
}

const current = () => toasts;

export function Toaster() {
  const list = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    current,
    current,
  );
  // The toasts are outside the page's own HTML, so they wait for the app to have attached to it.
  const attached = useAttached();
  if (!attached) return null;
  return createPortal(
    <div
      aria-live="polite"
      className="toaster pointer-events-none fixed inset-x-0 bottom-5 z-[300] flex flex-col items-center gap-2 px-4"
    >
      {list.map((t) => (
        <div
          key={t.id}
          className={cx(
            "flex max-w-[440px] items-center gap-2.5 rounded-card border bg-surface-1 px-4 py-2.5 text-ui shadow-float [&_svg]:size-4 [&_svg]:shrink-0",
            t.leaving ? "animate-out" : "animate-in",
            t.tone === "error"
              ? "border-[rgb(var(--brand-signal-drop)/0.4)]"
              : "border-line-strong",
          )}
        >
          {t.tone === "error" ? (
            <CircleAlert className="text-danger" />
          ) : (
            <CircleCheck className="text-ok" />
          )}
          {t.message}
          {t.action ? (
            <button
              type="button"
              onClick={() => {
                remove(t.id, true);
                t.action?.run();
              }}
              className="pointer-events-auto -my-1 -mr-2 ml-1 h-control-sm shrink-0 rounded-control px-2 font-medium text-accent transition-colors duration-(--dur-press) hover:bg-hover"
            >
              {t.action.label}
            </button>
          ) : null}
        </div>
      ))}
    </div>,
    document.body,
  );
}
