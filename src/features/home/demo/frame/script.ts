import { acceptCompletion } from "@codemirror/autocomplete";
import gsap from "gsap";
import { DEMO_DRAFT, DRAFT_ASSET, DRAFT_REQUEST, DRAFT_STEP, DRAFT_VECTOR } from "../sampleProject";
import {
  caretAfter,
  edit,
  endOf,
  find,
  Lost,
  type Point,
  pointAt,
  pointIn,
  type Stage,
  setField,
  typeInWriteUp,
  writeUp,
} from "./stage";

/*
 * The session the demo plays by itself, about 22 seconds: a draft finding is
 * opened, its last step is typed, the slash menu adds a request, a CVSS
 * vector rates it, its asset is named, and its printed page comes up.
 * Every beat acts on the app's own controls, so what it shows is what the
 * app does.
 */

/** Seconds between two typed characters, before the unevenness of a hand. */
const KEY = 0.042;
/** What "/request" leaves in the write-up, which the script types its own request over. */
const TEMPLATE = "GET / HTTP/1.1\nHost: ";
/** On the page while the script types in the write-up; the frame's stylesheet shows the caret by it. */
export const WRITING = "demo-writing";
const LAST_STEP = "Wait two days, then open the link from the email.";

/** A hand's rhythm: uneven, with a breath after a word and a longer one after a line. */
function gap(char: string, i: number): number {
  const wobble = 0.55 + ((((Math.sin(i * 12.9898) * 43758.5453) % 1) + 1) % 1) * 0.9;
  return KEY * wobble * (char === "\n" ? 5 : char === " " ? 1.7 : 1);
}

/**
 * Builds the script, paused. `fail` is told when the app is not where the
 * script expects it, and the script stops there.
 */
export function buildScript(
  { pointer, ring, caret }: Stage,
  fail: (error: unknown) => void,
): gsap.core.Timeline {
  const tl = gsap.timeline({ paused: true, defaults: { ease: "power2.inOut" } });
  /** Whether the write-up shows its caret, as it does while it has the focus. */
  const writing = (on: boolean) => document.documentElement.classList.toggle(WRITING, on);
  const safely =
    <T>(run: () => T, fallback: T) =>
    (): T => {
      try {
        return run();
      } catch (error) {
        fail(error);
        return fallback;
      }
    };
  const act = (run: () => void) => tl.call(safely(run, undefined));

  /** Glides the pointer to a place worked out when it sets off. */
  const glide = (to: () => Point, duration = 0.7, position = ">") => {
    const target = safely(to, { x: 0, y: 0 });
    tl.to(pointer, { x: () => target().x, y: () => target().y, duration }, position);
  };
  /** Presses the pointer down; the app is told at the bottom of the press. */
  const click = (run: () => void) => {
    tl.to(pointer, { scale: 0.88, duration: 0.09, ease: "power2.out" });
    act(run);
    tl.fromTo(
      ring,
      { scale: 0.4, autoAlpha: 0.5 },
      { scale: 1.7, autoAlpha: 0, duration: 0.45, ease: "power2.out" },
    ).to(pointer, { scale: 1, duration: 0.16, ease: "power2.out" }, "<");
  };
  /** Types `text` one key at a time. */
  const type = (text: string, key: (typed: string, char: string) => void, start = "+=0.25") => {
    [...text].forEach((char, i) => {
      const typed = text.slice(0, i + 1);
      tl.call(
        safely(() => key(typed, char), undefined),
        undefined,
        i === 0 ? start : `+=${gap(char, i)}`,
      );
    });
  };
  const typeWriteUp = (text: string, start?: string) =>
    type(text, (_typed, char) => typeInWriteUp(char), start);

  // The pointer comes in over the write-up.
  tl.addLabel("pick", 1.1);
  tl.set(pointer, { x: () => innerWidth * 0.56, y: () => innerHeight * 0.62, scale: 1 }, 0);
  tl.to(pointer, { autoAlpha: 1, duration: 0.3, ease: "power1.out" }, "pick-=0.3");

  // A finding is picked in the sidebar: the draft.
  const row = `#project-nav a[href$="/f/${DEMO_DRAFT}"]`;
  glide(() => pointIn(find(row), 0.42), 0.8, "pick");
  click(() => find(row).click());

  // Its last step is typed under the two it has.
  tl.addLabel("write", "+=0.55");
  glide(() => pointAt(writeUp(), endOf(writeUp(), LAST_STEP)), 0.65, "write");
  click(() => {
    const view = writeUp();
    view.dispatch({ selection: { anchor: endOf(view, LAST_STEP) } });
    writing(true);
  });
  typeWriteUp("\n3. ", "+=0.2");
  typeWriteUp(DRAFT_STEP, "+=0.12");

  // The slash menu adds a request and a response, and the request is typed over.
  tl.addLabel("evidence", "+=0.45");
  typeWriteUp("\n\n/req", "evidence");
  tl.addLabel("menu", "+=0.9");
  tl.call(
    safely(() => {
      edit((view) => {
        if (!acceptCompletion(view)) throw new Lost("The slash menu was not open");
        const end = endOf(view, TEMPLATE);
        view.dispatch({ selection: { anchor: end - TEMPLATE.length, head: end } });
      });
    }, undefined),
    undefined,
    "menu",
  );
  typeWriteUp(DRAFT_REQUEST, "+=0.6");

  // A CVSS vector is pasted, and the severity follows it.
  tl.addLabel("score", "+=0.5");
  glide(() => pointIn(find("#field-cvss"), 0.3), 0.75, "score");
  click(() => {
    writing(false);
    caretAfter(caret, find("#field-cvss"));
  });
  act(() => {
    setField(find("#field-cvss"), DRAFT_VECTOR);
    caret.style.visibility = "hidden";
  });
  tl.addLabel("asset", "+=1.25");

  // The affected asset is named.
  const asset = () => find<HTMLTextAreaElement>("#field-assets");
  glide(() => pointIn(asset(), 0.3), 0.4, "asset");
  click(() => caretAfter(caret, asset()));
  type(DRAFT_ASSET, (typed) => {
    setField(asset(), typed);
    caretAfter(caret, asset());
  });
  act(() => {
    caret.style.visibility = "hidden";
  });

  // Its printed page comes up, and stays to be read.
  tl.addLabel("print", "+=0.55");
  const preview = '#project-nav a[href$="/report"]';
  glide(() => pointIn(find(preview), 0.5), 0.8, "print");
  click(() => find(preview).click());
  tl.to(pointer, { autoAlpha: 0, duration: 0.3, ease: "power1.in" }, "+=0.2");
  tl.to({}, { duration: 3.4 });
  return tl;
}
