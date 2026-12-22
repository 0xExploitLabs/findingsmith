import { Moon, Sun } from "lucide-react";
import { flushSync } from "react-dom";
import { rememberScheme, setScheme, useScheme } from "../state/scheme";
import { reducedMotion } from "./motion";
import { IconButton } from "./primitives";

/** Switches between the light and the dark theme. `className` sizes it where it sits. */
export function ThemeToggle({ className = "size-7" }: { className?: string }) {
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
      {scheme === "dark" ? <Sun /> : <Moon />}
    </IconButton>
  );
}
