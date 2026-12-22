import { Moon, Sun } from "lucide-react";
import { flushSync } from "react-dom";
import { rememberScheme, setScheme, useScheme } from "../state/scheme";
import { reducedMotion } from "./motion";
import { IconButton } from "./primitives";

/** Switches between the light and the dark theme. `className` places it where it sits. */
export function ThemeToggle({ className }: { className?: string }) {
  const scheme = useScheme();
  const next = scheme === "dark" ? "light" : "dark";
  return (
    <IconButton
      label={`Switch to ${next} theme`}
      onClick={() => {
        // Kept at once: the cross-fade below shows the theme a frame or more later,
        // and a reload in that gap must still open in the theme that was chosen.
        rememberScheme(next);
        // A short cross-fade, so the whole screen does not cut from one palette to the other.
        if (document.startViewTransition && !reducedMotion()) {
          document.startViewTransition(() => flushSync(() => setScheme(next)));
        } else setScheme(next);
      }}
      className={className}
    >
      {/* Both are drawn and the theme on the page shows one, so the site's
          HTML, written before the visitor's theme is known, holds the right one. */}
      <Sun className="in-data-[scheme=light]:hidden" />
      <Moon className="in-data-[scheme=dark]:hidden" />
    </IconButton>
  );
}
