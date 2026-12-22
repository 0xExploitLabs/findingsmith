import { useEffect } from "react";

/**
 * Keeps the visitor on the demo's page. A link inside the report is followed
 * without a step in the page's history; a link that leaves the site and a
 * download are not followed, and `outside` is told what was held back.
 */
export function useStayInside(outside: (message: string) => void) {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const link = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!link || e.defaultPrevented) return;
      e.preventDefault();
      const to = link.getAttribute("href") ?? "";
      if (!to.startsWith("#")) return outside("Links are off in the demo.");
      history.replaceState(null, "", to);
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [outside]);

  // The app starts a download by clicking a link it has just made.
  useEffect(() => {
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
      if (this.hasAttribute("download")) outside("Downloads are off in the demo.");
      else click.call(this);
    };
    return () => {
      HTMLAnchorElement.prototype.click = click;
    };
  }, [outside]);
}
