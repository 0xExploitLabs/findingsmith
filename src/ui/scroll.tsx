/** Whether the visitor asked for less motion. Read it when needed: it can change while the page is open. */
export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
