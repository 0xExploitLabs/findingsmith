import { MOD_KEY } from "../../ui/platform";

export interface Shortcut {
  /** As it is shown beside its command and in tooltips: "Ctrl Alt L". */
  keys: string;
  matches: (e: KeyboardEvent) => boolean;
}

const mod = (e: KeyboardEvent) => e.ctrlKey || e.metaKey;
const withMod =
  (key: string, alt = false) =>
  (e: KeyboardEvent) =>
    mod(e) && e.altKey === alt && !e.shiftKey && e.key.toLowerCase() === key;
// In the write-up, Alt+Up and Alt+Down move lines: the editor takes them first.
const withAlt = (key: string) => (e: KeyboardEvent) =>
  e.altKey && !mod(e) && !e.shiftKey && !e.defaultPrevented && e.key === key;

/** Every shortcut inside a project, in one place for the handler and for what shows them. */
export const SHORTCUTS = {
  search: { keys: `${MOD_KEY} K`, matches: withMod("k") },
  sidebar: { keys: `${MOD_KEY} \\`, matches: withMod("\\") },
  rail: { keys: `${MOD_KEY} .`, matches: withMod(".") },
  newFinding: { keys: `${MOD_KEY} Alt N`, matches: withMod("n", true) },
  library: { keys: `${MOD_KEY} Alt L`, matches: withMod("l", true) },
  previous: { keys: "Alt ↑", matches: withAlt("ArrowUp") },
  next: { keys: "Alt ↓", matches: withAlt("ArrowDown") },
} satisfies Record<string, Shortcut>;
