/**
 * Puts text on the clipboard, and says whether it got there. A browser can
 * refuse: the visitor turned it off, the page is not in front, or it was
 * opened over plain HTTP, where there is no clipboard at all.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
