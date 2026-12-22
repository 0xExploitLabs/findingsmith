/*
 * What the landing page and the demo's frame say to each other. The frame is
 * the app itself in an iframe of the same origin, so these are plain calls:
 * the frame hands its `DemoFrame` to the page in a `READY` event on the
 * iframe element, and the page answers with its `DemoHost`.
 */

/** Who is using the demo: its own script, or the visitor. */
export type DemoState = "playing" | "yours";

/** The page around the demo, as the frame sees it. */
export interface DemoHost {
  /** The script started, or it stopped and the app is the visitor's. */
  state: (state: DemoState) => void;
  /** The visitor did something in the app: the idle clock starts again. */
  activity: () => void;
  /** The one way out of the demo: start a real project. */
  newProject: () => void;
}

/** The demo's frame, as the page sees it. */
export interface DemoFrame {
  connect: (host: DemoHost) => void;
  /** Plays the script from a clean sample project, over again when `loop` is set. */
  play: (loop: boolean) => void;
  /** Pauses the script while the demo is off screen or the tab is hidden. */
  hold: (held: boolean) => void;
  /** Stops the script where it is and leaves the app to the visitor. */
  takeOver: () => void;
  /**
   * A press the page caught over the playing demo, in the frame's own
   * coordinates: it lands on what is under it, as if the app had been live.
   */
  press: (x: number, y: number) => void;
  /** The end of that press. */
  lift: (x: number, y: number) => void;
}

/** The event the frame sends on its iframe element once the app is drawn. */
const READY = "findingsmith:demo-ready";

/** The frame's side: hands itself to the page around it. */
export function announce(frame: DemoFrame) {
  window.frameElement?.dispatchEvent(new CustomEvent(READY, { detail: frame }));
}

/** The page's side: calls `ready` with the frame once it has announced itself. Returns what stops listening. */
export function onAnnounced(iframe: HTMLIFrameElement, ready: (frame: DemoFrame) => void) {
  // Only `announce` sends this event, so what it carries is a DemoFrame.
  const heard = (event: Event) => ready((event as CustomEvent<DemoFrame>).detail);
  iframe.addEventListener(READY, heard);
  return () => iframe.removeEventListener(READY, heard);
}

/** The address of the frame's page. */
export const FRAME_URL = "/demo.html";
