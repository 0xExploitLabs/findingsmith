import { Moon, Sun } from "lucide-react";
import { flushSync } from "react-dom";
import { setScheme, useScheme } from "../state/scheme";
import { IconButton } from "./primitives";
import { reducedMotion } from "./scroll";

export function ThemeToggle() {
  const scheme = useScheme();
  const next = scheme === "dark" ? "light" : "dark";
  return (
    <IconButton
      label={`Switch to ${next} theme`}
      onClick={() => {
        // A short cross-fade, so the whole screen does not cut from one palette to the other.
        if (document.startViewTransition && !reducedMotion()) {
          document.startViewTransition(() => flushSync(() => setScheme(next)));
        } else setScheme(next);
      }}
      className="size-7"
    >
      {scheme === "dark" ? <Sun /> : <Moon />}
    </IconButton>
  );
}
