import { CircleAlert, CircleCheck } from "lucide-react";
import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { cx } from "./primitives";

interface Toast {
  id: number;
  message: string;
  tone: "ok" | "error";
  leaving?: boolean;
}

let toasts: Toast[] = [];
let next = 1;
const listeners = new Set<() => void>();
const emit = () => {
  for (const l of listeners) l();
};

export function toast(message: string, tone: Toast["tone"] = "ok"): void {
  const id = next++;
  // Three at most: a burst of actions should not bury the page under its receipts.
  toasts = [...toasts.slice(-2), { id, message, tone }];
  emit();
  setTimeout(
    () => {
      toasts = toasts.map((t) => (t.id === id ? { ...t, leaving: true } : t));
      emit();
      // Gone once its exit has played: the same length as --dur-micro.
      setTimeout(() => {
        toasts = toasts.filter((t) => t.id !== id);
        emit();
      }, 120);
    },
    tone === "error" ? 6000 : 3200,
  );
}

export function Toaster() {
  const list = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => toasts,
  );
  return createPortal(
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-5 z-[300] flex flex-col items-center gap-2 px-4"
    >
      {list.map((t) => (
        <div
          key={t.id}
          className={cx(
            "flex max-w-[440px] items-center gap-2.5 rounded-xl border bg-surface-2 px-4 py-2.5 text-[13px] shadow-pop [&_svg]:size-4 [&_svg]:shrink-0",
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
        </div>
      ))}
    </div>,
    document.body,
  );
}
