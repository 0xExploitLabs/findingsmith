import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

gsap.registerPlugin(ScrollTrigger);

/** The keys a browser scrolls a page with. */
const SCROLL_KEYS = new Set([" ", "PageUp", "PageDown", "Home", "End", "ArrowUp", "ArrowDown"]);

export interface SmoothScroll {
  /** Travels to an element, stopping short of the floating header as the scroller's scroll padding says. */
  scrollTo(target: HTMLElement, onArrive?: () => void): void;
  /** Holds the page still, mid-glide too, while something covers it; then lets it go. */
  hold(on: boolean): void;
  stop(): void;
}

/**
 * Smooths the wheel on one scrolling page. Only the wheel is eased: keys, the
 * scrollbar, touch, find-in-page and focus scroll natively, and Lenis follows
 * whichever moved the page. It runs on GSAP's ticker and tells ScrollTrigger
 * of every step, so scroll-driven motion and the scroll share one frame.
 * This module carries Lenis and GSAP: load it lazily, on the site pages only.
 */
export function startSmoothScroll(scroller: HTMLElement, content: HTMLElement): SmoothScroll {
  const lenis = new Lenis({
    wrapper: scroller,
    content,
    eventsTarget: scroller,
    lerp: 0.115,
    autoRaf: false,
    // A table, a row of pages or a menu inside the page keeps its own scrolling.
    allowNestedScroll: true,
  });
  lenis.on("scroll", ScrollTrigger.update);
  // A key that scrolls, or a grab of the scrollbar, takes the page over from a
  // glide still in flight; otherwise the glide's last steps would fight it.
  const handOver = () => {
    if (lenis.isScrolling === "smooth") lenis.reset();
  };
  const onKey = (e: KeyboardEvent) => {
    if (SCROLL_KEYS.has(e.key)) handOver();
  };
  const onPress = (e: PointerEvent) => {
    // A press on the scroller itself, not on anything in it, is on its scrollbar.
    if (e.target === scroller) handOver();
  };
  window.addEventListener("keydown", onKey, true);
  scroller.addEventListener("pointerdown", onPress);
  const tick = (seconds: number) => lenis.raf(seconds * 1000);
  gsap.ticker.add(tick);
  // The scroll never jumps ahead to make up for a dropped frame.
  gsap.ticker.lagSmoothing(0);
  return {
    scrollTo(target, onArrive) {
      // Lenis measures the page a moment after it grows, and never travels past
      // the height it knows: a part that has only just arrived is beyond it.
      lenis.resize();
      lenis.scrollTo(target, {
        duration: 1.1,
        onComplete: () => {
          // The page may have grown on the way. Where it has not, this moves nothing.
          target.scrollIntoView();
          onArrive?.();
        },
      });
    },
    hold(on) {
      if (on) lenis.stop();
      else lenis.start();
    },
    stop() {
      window.removeEventListener("keydown", onKey, true);
      scroller.removeEventListener("pointerdown", onPress);
      gsap.ticker.remove(tick);
      lenis.destroy();
    },
  };
}
