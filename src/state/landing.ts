import { useRef, useSyncExternalStore } from "react";

/*
 * The landing page is built into the site's HTML (src/pages/render.tsx), so a
 * reader that runs no script has all of it, and a first visit has its first
 * screen at once. A script in index.html decides before the first paint what
 * this visit does with it, and writes that on <html>:
 *
 * data-landing
 * - "off": the visit does not start on that page. Its address leads into a
 *   project, or this browser holds projects, which the landing page lists.
 *   The HTML's page stays unseen and the app draws its own first screen.
 * - "enter": the visit starts there, and the hero waits, unseen, for its entrance.
 * - "rest": it starts there with the hero's words at rest: with reduced
 *   motion, or when the app was long in coming and the words stopped waiting.
 *   The picture of the app under them is still unseen: the app fits it to the
 *   screen, so it is shown once the app has.
 * - absent: the hero is the app's, or the app never came and the page is
 *   shown as the HTML has it.
 *
 * data-tour="coming": the visit starts there, and the tour under the first
 * screen is kept undrawn, a screen's height held for it, until its code has
 * arrived. The first screen is then drawn and its code fetched without the
 * tour's layout and fonts in the way, the order the app keeps when it draws
 * the page itself. If the code never comes, index.html draws the tour anyway.
 */
const html = () => document.documentElement;

/** Whether the page in the HTML is the one this visit starts on. */
export const landingStays = (): boolean => html().dataset.landing !== "off";

/** Takes the HTML's page away, so the app can draw its own first screen. */
export function dropLanding(root: HTMLElement): void {
  root.replaceChildren();
  delete html().dataset.landing;
  delete html().dataset.tour;
}

/** Draws the tour that was kept undrawn: its code is here. */
export function showTour(): void {
  delete html().dataset.tour;
}

/** Lets the hero be seen, and says whether it was waiting for its entrance. */
export function releaseHero(): boolean {
  const waiting = html().dataset.landing === "enter";
  delete html().dataset.landing;
  return waiting;
}

/** index.html marks the last button pressed before the app could answer it. */
const EARLY_PRESS = "data-early-press";

/** From here on the app answers every press itself, and index.html stops marking them. */
export function answerPresses(): void {
  html().dataset.attached = "";
}

/** Presses again the button that was pressed before the app had attached to the page. */
export function repeatEarlyPress(): void {
  const pressed = document.querySelector<HTMLElement>(`[${EARLY_PRESS}]`);
  pressed?.removeAttribute(EARLY_PRESS);
  pressed?.click();
}

const never = () => () => {};

/**
 * False where a page is drawn ahead of time, and while the app attaches to
 * that HTML; true from then on. What is not in the HTML, such as a portal,
 * waits for it.
 */
export function useAttached(): boolean {
  return useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
}

/**
 * Whether what calls this was on the page already, drawn from the site's
 * HTML, when the app attached to it. Answered once, as it is first drawn.
 */
export function useFromHtml(): boolean {
  return useRef(!useAttached()).current;
}
