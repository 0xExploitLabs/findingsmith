import { Play, Plus, RotateCcw } from "lucide-react";
import {
  type MouseEvent as ReactMouseEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { reducedMotion } from "../../../ui/motion";
import { cx } from "../../../ui/primitives";
import { useEvent } from "../../../ui/useEvent";
import { AppShot } from "../visuals/EditorShot";
import { type DemoFrame, type DemoState, FRAME_URL, onAnnounced } from "./protocol";

/** The app's window in the hero: the size the demo's frame is laid out at. */
const WIDTH = 1100;
const HEIGHT = 680;
/**
 * From this width the demo is live; below it the hero shows a picture. The
 * strip under the demo is hidden below the same width, by its class.
 */
const LIVE = "(min-width: 1024px)";
/**
 * How long the visitor may leave the demo alone before it plays again from a
 * clean report. A minute is longer than a pause to read or think, and short
 * enough that someone who scrolled on finds it playing when they come back.
 */
const IDLE = 60_000;

const ALT =
  "The finding editor: the findings in a sidebar, the SQL injection write-up under its title, and its severity, CVSS score and affected assets in the details rail.";

const FRAME = "overflow-hidden rounded-dialog border border-line-strong bg-surface-1 shadow-page";

function useLiveWidth(): boolean {
  return useSyncExternalStore(
    (changed) => {
      const query = matchMedia(LIVE);
      query.addEventListener("change", changed);
      return () => query.removeEventListener("change", changed);
    },
    () => matchMedia(LIVE).matches,
    // The site's HTML holds the picture: the demo is loaded by the browser that shows it.
    () => false,
  );
}

/**
 * The app in the hero. It is drawn at once as a picture, from the app's own
 * parts. On a wide screen the app itself then loads into a frame over the
 * picture, on a sample project held in memory, and plays a short session;
 * the visitor can take it over at any moment. On a narrow screen it stays a
 * picture: a phone gets the finding as the app shows it on a phone.
 */
export function HeroDemo({ onNewProject }: { onNewProject: () => void }) {
  const wide = useLiveWidth();
  return (
    <>
      <figure className="m-0 md:hidden">
        <figcaption className="sr-only">{ALT}</figcaption>
        <div inert aria-hidden="true" className={cx(FRAME, "h-[560px] select-none text-ui")}>
          <AppShot compact />
        </div>
      </figure>
      <Stage live={wide} onNewProject={onNewProject} />
    </>
  );
}

/** Runs `task` when the browser has nothing else to do; returns what calls it off. */
function whenIdle(task: () => void): () => void {
  // Safari has no idle callback: there, a moment after the page has settled.
  if (!("requestIdleCallback" in window)) {
    const timer = setTimeout(task, 1200);
    return () => clearTimeout(timer);
  }
  const idle = requestIdleCallback(task, { timeout: 3000 });
  return () => cancelIdleCallback(idle);
}

/** Where the demo is in its life: a picture, loading under it, then shown. */
type Phase = "picture" | "loading" | "shown";

function Stage({ live, onNewProject }: { live: boolean; onNewProject: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const iframe = useRef<HTMLIFrameElement>(null);
  const takeOverButton = useRef<HTMLButtonElement>(null);
  const controls = useRef<HTMLDivElement>(null);
  const frame = useRef<DemoFrame | null>(null);
  const [scale, setScale] = useState(1);
  const [phase, setPhase] = useState<Phase>("picture");
  const [state, setState] = useState<DemoState>("yours");
  /** Whether the script has played at all: with reduced motion it waits to be asked. */
  const [played, setPlayed] = useState(false);
  /** A press that began on the playing demo and has not ended. */
  const [pressing, setPressing] = useState(false);
  const lastActivity = useRef(0);
  /** After a replay that took the focus's place away, the focus goes to "Take over". */
  const refocus = useRef(false);
  /** Whether the last press on the playing demo was the mouse's, which is handed on as it happens. */
  const byMouse = useRef(false);

  // The window is laid out at its own width and scaled to the room it has.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      if (el.clientWidth) setScale(Math.min(1, el.clientWidth / WIDTH));
    };
    measure();
    const resized = new ResizeObserver(measure);
    resized.observe(el);
    return () => resized.disconnect();
  }, []);

  // The app is loaded once the hero is on screen and the browser has nothing else to do.
  useEffect(() => {
    const el = box.current;
    if (!live || !el) {
      frame.current = null;
      setPhase("picture");
      setState("yours");
      return;
    }
    let cancel = () => {};
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      seen.disconnect();
      cancel = whenIdle(() => setPhase("loading"));
    });
    seen.observe(el);
    return () => {
      seen.disconnect();
      cancel();
    };
  }, [live]);

  const start = useEvent((to: DemoFrame) => {
    frame.current = to;
    to.connect({
      state: (next) => {
        // At once, not on the next render: a press handed over must find the frame live.
        if (iframe.current) iframe.current.inert = next === "playing";
        setState(next);
        if (next === "playing") setPlayed(true);
        lastActivity.current = performance.now();
      },
      activity: () => {
        lastActivity.current = performance.now();
      },
      newProject: onNewProject,
    });
    setPhase("shown");
    if (!reducedMotion()) to.play(true);
  });

  useEffect(() => {
    const el = iframe.current;
    if (phase !== "loading" || !el) return;
    return onAnnounced(el, start);
  }, [phase, start]);

  // The script waits while the demo is off screen or the tab is hidden.
  useEffect(() => {
    const el = box.current;
    if (phase !== "shown" || !el) return;
    let onScreen = true;
    const hold = () => frame.current?.hold(!onScreen || document.hidden);
    const seen = new IntersectionObserver(
      ([entry]) => {
        onScreen = entry?.isIntersecting ?? true;
        hold();
      },
      { threshold: 0.2 },
    );
    seen.observe(el);
    document.addEventListener("visibilitychange", hold);
    return () => {
      seen.disconnect();
      document.removeEventListener("visibilitychange", hold);
    };
  }, [phase]);

  const replay = useEvent((loop: boolean) => {
    const el = iframe.current;
    // The frame gives up the focus as the script takes it over: keep the visitor's place.
    refocus.current =
      document.activeElement === el || !!controls.current?.contains(document.activeElement);
    frame.current?.play(loop);
  });

  // Left alone for a while, the demo plays again from a clean report.
  useEffect(() => {
    if (phase !== "shown" || state !== "yours" || !played) return;
    const clock = setInterval(() => {
      if (performance.now() - lastActivity.current > IDLE && !reducedMotion()) replay(true);
    }, 5000);
    return () => clearInterval(clock);
  }, [phase, state, played, replay]);

  useEffect(() => {
    if (state !== "playing" || !refocus.current) return;
    refocus.current = false;
    takeOverButton.current?.focus({ preventScroll: true });
  }, [state]);

  /** A point of the page, in the frame's own coordinates. */
  const inFrame = (e: ReactMouseEvent): [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect();
    return [(e.clientX - rect.left) / scale, (e.clientY - rect.top) / scale];
  };

  const shown = phase === "shown";
  const playing = shown && state === "playing";
  return (
    <figure className="m-0 min-w-0 [contain:inline-size] max-md:hidden">
      <figcaption className="sr-only">{ALT}</figcaption>
      {shown && !playing ? (
        <button
          type="button"
          onClick={() => controls.current?.querySelector("button")?.focus()}
          className="sr-only rounded-full bg-surface-1 px-3.5 text-[13px] font-medium shadow-page focus-visible:not-sr-only focus-visible:absolute focus-visible:z-10 focus-visible:-mt-10 focus-visible:h-8"
        >
          Skip the demo
        </button>
      ) : null}
      <div ref={box} className={cx(FRAME, "relative")} style={{ height: HEIGHT * scale + 2 }}>
        <div
          className="relative origin-top-left"
          style={{ width: WIDTH, height: HEIGHT, transform: `scale(${scale})` }}
        >
          {phase === "shown" ? null : (
            <div inert aria-hidden="true" className="absolute inset-0 select-none text-ui">
              <AppShot />
            </div>
          )}
          {phase === "picture" ? null : (
            <iframe
              ref={iframe}
              src={FRAME_URL}
              title="Live demo: the finding editor on a sample report"
              // No downloads, no new windows and no leaving the page from inside it.
              sandbox="allow-scripts allow-same-origin"
              className={cx("absolute inset-0 size-full border-0", !shown && "invisible")}
            />
          )}
        </div>
        {playing || pressing ? (
          // While the script plays, the app is out of reach of the keyboard and of
          // assistive technology. A press on it stops the script and is handed on,
          // so the first click already lands on what it was aimed at.
          // biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: for a pointer only; "Take over" is the keyboard's way in
          <div
            className="absolute inset-0"
            onPointerDown={(e) => {
              byMouse.current = e.pointerType === "mouse";
              if (!byMouse.current || e.button !== 0) return;
              e.preventDefault();
              e.currentTarget.setPointerCapture(e.pointerId);
              setPressing(true);
              frame.current?.press(...inFrame(e));
            }}
            onPointerUp={(e) => {
              if (!byMouse.current) return;
              frame.current?.lift(...inFrame(e));
              setPressing(false);
            }}
            onPointerCancel={() => setPressing(false)}
            onClick={(e) => {
              // A tap takes over with its click, the last event a finger sends: any sooner, the
              // rest would reach the live frame as a second tap. A swipe scrolls and has no click.
              if (byMouse.current) return;
              frame.current?.press(...inFrame(e));
              frame.current?.lift(...inFrame(e));
            }}
          />
        ) : null}
      </div>
      {/* Under a live demo only. The width shows it, not the script, so the
          site's HTML holds its room on any screen and nothing below it moves. */}
      <div
        ref={controls}
        className="mt-3 flex h-8 items-center gap-2 pl-1 text-[13px] text-ink-muted max-[1024px]:hidden"
      >
        <span
          aria-hidden="true"
          className={cx("size-1.5 shrink-0 bg-accent", playing && "motion-safe:animate-pulse")}
        />
        <p className="min-w-0 truncate">
          {!shown
            ? "A sample report in the real editor."
            : playing
              ? "Playing by itself. Click the app to take over."
              : played
                ? "Yours to try. Nothing here is saved."
                : "A live demo, yours to try. Nothing here is saved."}
        </p>
        <span className="flex-1" />
        {playing ? (
          <StripButton
            ref={takeOverButton}
            onClick={() => {
              frame.current?.takeOver();
              iframe.current?.focus();
            }}
          >
            Take over
          </StripButton>
        ) : shown ? (
          <>
            <StripButton onClick={() => replay(!reducedMotion())}>
              {played ? <RotateCcw aria-hidden="true" /> : <Play aria-hidden="true" />}
              {played ? "Replay" : "Play"}
            </StripButton>
            <StripButton onClick={onNewProject}>
              <Plus aria-hidden="true" />
              New project
            </StripButton>
          </>
        ) : null}
      </div>
    </figure>
  );
}

/** A small pill under the demo, in the site's own button shape. */
function StripButton({
  ref,
  onClick,
  children,
}: {
  ref?: React.Ref<HTMLButtonElement>;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      className="inline-flex h-8 shrink-0 select-none items-center gap-1.5 whitespace-nowrap rounded-full bg-surface-1 px-3.5 text-[13px] font-medium text-ink shadow-page transition-[background-color,scale] duration-(--dur-press) ease-(--ease-enter) hover:bg-surface-2 active:scale-[0.97] [&_svg]:size-3.5"
    >
      {children}
    </button>
  );
}
