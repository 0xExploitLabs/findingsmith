import { type CSSProperties, type ElementType, type ReactNode, useEffect, useRef } from "react";
import { cx } from "./primitives";

/** Whether the visitor asked for less motion. Read it when needed: it can change while the page is open. */
export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/* One watcher for every rising element on the page. An element is shown the
   first time it comes into view and then forgotten, so nothing replays when
   the page scrolls back. */
let watcher: IntersectionObserver | null = null;
function watch(el: Element): () => void {
  watcher ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.setAttribute("data-shown", "");
        watcher?.unobserve(entry.target);
      }
    },
    // Shown once a sliver of it is above the foot of the screen.
    { rootMargin: "0px 0px -6% 0px" },
  );
  watcher.observe(el);
  return () => watcher?.unobserve(el);
}

/**
 * Rises 12px and fades in the first time it scrolls into view: the entrance
 * every section of the landing page shares. `step` staggers it after its
 * neighbours in a row, 60ms each. With reduced motion it is simply there.
 */
export function Rise({
  as: Tag = "div",
  step = 0,
  className,
  children,
}: {
  as?: ElementType;
  step?: number;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    return el ? watch(el) : undefined;
  }, []);
  return (
    <Tag
      ref={ref}
      className={cx("rise-in", className)}
      style={step ? ({ "--step": step } as CSSProperties) : undefined}
    >
      {children}
    </Tag>
  );
}
