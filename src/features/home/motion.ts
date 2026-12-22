import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { type RefObject, useEffect, useLayoutEffect } from "react";
import { releaseHero, useFromHtml } from "../../state/landing";
import { useEvent } from "../../ui/useEvent";

gsap.registerPlugin(ScrollTrigger);

/* Everything here is for a visitor who has not asked for less motion. Nothing
   is hidden in the markup or the styles: GSAP sets an element's starting
   state itself, so a page whose motion never loads or never runs is at rest. */
const MOTION = "(prefers-reduced-motion: no-preference)";

/** The page that scrolls, which every scroll-driven effect is measured against. */
const scrollerOf = (el: Element) => el.closest<HTMLElement>("[data-scroller]");

/**
 * How a part of the page arrives, by what it is:
 * - "head": a heading and its sentence rise, one after the other;
 * - "picture": a product picture is uncovered from its top, as a page prints;
 * - "deal": cards in a row are dealt out, each a beat after the last;
 * - "cascade": the rows of a list or a table follow each other in quickly;
 * - "lines": a display headline's lines rise out from under their own baseline;
 * - "band": a band of colour is uncovered the same way, then the pixels at its corner step in.
 */
export type RevealKind = "head" | "picture" | "deal" | "cascade" | "lines" | "band";

/** Marks an element to arrive in one of the page's ways the first time it scrolls into view. */
export const reveal = (kind: RevealKind) => ({ "data-reveal": kind }) as const;

const SETTLED = "transform,opacity";

type Reveal = (el: HTMLElement, scrollTrigger: ScrollTrigger.Vars) => void;

/** An element's children rise into place and fade in, one after the other. */
const rise =
  (vars: gsap.TweenVars): Reveal =>
  (el, scrollTrigger) => {
    gsap.from(el.children, {
      opacity: 0,
      duration: 0.9,
      ease: "expo.out",
      stagger: 0.09,
      clearProps: SETTLED,
      ...vars,
      scrollTrigger,
    });
  };

/** A display headline's lines, and how each rises out from under its own baseline. */
const LINES = "[data-line] > span";
const LINE_RISE = {
  yPercent: 112,
  duration: 1.1,
  ease: "expo.out",
  stagger: 0.09,
  clearProps: "transform",
} satisfies gsap.TweenVars;

/** A timeline that uncovers an element from its top, as a page prints, for what comes with it to join. */
const uncover = (el: HTMLElement, scrollTrigger: ScrollTrigger.Vars) => {
  const radius = getComputedStyle(el).borderRadius;
  return gsap
    .timeline({ scrollTrigger, defaults: { duration: 1.1, ease: "expo.out" } })
    .fromTo(
      el,
      { clipPath: `inset(0% 0% 100% 0% round ${radius})` },
      { clipPath: `inset(0% 0% 0% 0% round ${radius})`, clearProps: "clipPath" },
      0,
    );
};

const REVEALS: Record<RevealKind, Reveal> = {
  head: rise({ y: 28 }),
  deal: rise({ y: 44 }),
  cascade: rise({ y: 14, duration: 0.6, ease: "power3.out", stagger: 0.045 }),
  picture: (el, scrollTrigger) => {
    uncover(el, scrollTrigger).from(el.children, { y: 40, clearProps: "transform" }, 0);
  },
  lines: (el, scrollTrigger) => {
    gsap.from(el.querySelectorAll(LINES), { ...LINE_RISE, scrollTrigger });
  },
  band: (el, scrollTrigger) => {
    uncover(el, scrollTrigger).from(
      el.querySelectorAll(".pixel-corner > i"),
      { opacity: 0, scale: 0.4, duration: 0.5, stagger: 0.05, clearProps: SETTLED },
      0.35,
    );
  },
};

const isRevealKind = (kind: string | undefined): kind is RevealKind =>
  kind !== undefined && kind in REVEALS;

/**
 * Brings in every marked element under `root` the first time it scrolls into
 * view, and never again. An element already on screen when the page loads, by
 * a reload or a link to a part, arrives at once.
 */
export function useReveals(root: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = root.current;
    const scroller = el && scrollerOf(el);
    if (!el || !scroller) return;
    const media = gsap.matchMedia();
    media.add(MOTION, () => {
      for (const target of el.querySelectorAll<HTMLElement>("[data-reveal]")) {
        const kind = target.dataset.reveal;
        if (isRevealKind(kind)) {
          REVEALS[kind](target, { trigger: target, scroller, start: "top 88%", once: true });
        }
      }
    });
    return () => media.revert();
  }, [root]);
}

/**
 * The first screen's one moment: the headline's lines rise out from under
 * their baselines, the sentence, the buttons and the facts follow, and the
 * app comes up beneath them, while the cloud gathers around it all.
 *
 * A hero drawn from the site's HTML is kept unseen for this moment. If the app
 * was long in coming it has stopped waiting, has been read, and stays at rest.
 */
export function useHeroEntrance(root: RefObject<HTMLElement | null>) {
  const fromHtml = useFromHtml();
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const waiting = releaseHero();
    if (fromHtml && !waiting) return;
    const media = gsap.matchMedia();
    media.add(MOTION, () => {
      const pick = gsap.utils.selector(el);
      gsap
        .timeline({ defaults: { ease: "expo.out" } })
        .from(pick(LINES), LINE_RISE, 0)
        .from(
          pick('[data-hero="rise"]'),
          { y: 22, opacity: 0, duration: 0.9, stagger: 0.08, clearProps: SETTLED },
          0.2,
        )
        // The app is solid almost at once, so the cloud behind it never shows through it for long.
        .from(pick('[data-hero="app"]'), { y: 56, duration: 1.1, clearProps: "transform" }, 0.25)
        .from(
          pick('[data-hero="app"]'),
          { opacity: 0, duration: 0.25, ease: "none", clearProps: "opacity" },
          0.25,
        );
    });
    return () => media.revert();
  }, [root, fromHtml]);
}

/**
 * Keeps scroll-driven motion in step with the page's height, which changes
 * after the first screen: the tour arrives, fonts settle, an answer opens.
 */
export function useScrollRefresh(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const content = root.current && scrollerOf(root.current)?.firstElementChild;
    if (!content) return;
    let height = content.clientHeight;
    let timer = 0;
    const resized = new ResizeObserver(() => {
      if (content.clientHeight === height) return;
      height = content.clientHeight;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => ScrollTrigger.refresh(), 150);
    });
    resized.observe(content);
    return () => {
      window.clearTimeout(timer);
      resized.disconnect();
    };
  }, [root]);
}

/**
 * Slides `track` sideways by `travel` pixels while the page scrolls `hold`
 * pixels past the top of `section`, and reports how far along it is, 0 to 1.
 * Only a transform is written.
 */
export function useScrollRun(
  section: RefObject<HTMLElement | null>,
  track: RefObject<HTMLElement | null>,
  { travel, hold, on }: { travel: number; hold: number; on: boolean },
  onProgress: (progress: number) => void,
) {
  const report = useEvent(onProgress);
  useLayoutEffect(() => {
    const el = section.current;
    const pages = track.current;
    const scroller = el && scrollerOf(el);
    if (!on || !hold || !el || !pages || !scroller) return;
    const context = gsap.context(() => {
      gsap.to(pages, {
        x: -travel,
        ease: "none",
        scrollTrigger: {
          trigger: el,
          scroller,
          start: "top top",
          end: `+=${hold}`,
          scrub: true,
          onUpdate: (self) => report(self.progress),
        },
      });
    });
    return () => context.revert();
  }, [section, track, travel, hold, on, report]);
}
