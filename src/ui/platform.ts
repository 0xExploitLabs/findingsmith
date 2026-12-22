import { useAttached } from "../state/landing";

const APPLE_MOD = "⌘";
const PC_MOD = "Ctrl";

/** The modifier a keyboard shortcut is written with: the Command key on Apple devices. */
export const MOD_KEY =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform)
    ? APPLE_MOD
    : PC_MOD;

/**
 * A shortcut's keys as the page writes them. The site's HTML is written before
 * the device is known, so for a PC: attaching to it, the app first reads the
 * keys that way, then as the device writes them.
 */
export function useKeys(keys: string | undefined): string | undefined {
  const attached = useAttached();
  return attached ? keys : keys?.replaceAll(APPLE_MOD, PC_MOD);
}
