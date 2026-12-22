import { EditorView } from "@codemirror/view";
import { flushSync } from "react-dom";

/*
 * The script's hands: a drawn pointer and a drawn caret laid over the app,
 * and the ways it reaches the app's own controls. The script never takes the
 * focus, so nothing it does is announced or moves the visitor's place on the
 * page: it clicks with `click()`, types by handing text to the editor or the
 * field, and draws the caret a focused field would show.
 */

export interface Point {
  x: number;
  y: number;
}

export interface Stage {
  pointer: HTMLElement;
  ring: HTMLElement;
  caret: HTMLElement;
  remove: () => void;
}

const POINTER = `<svg viewBox="0 0 18 22" width="18" height="22"><path d="M1.5 1.5v16.4l4.3-3.8 3 6.6 2.5-1.1-3-6.5h5.8z" fill="#16161a" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>`;

export function createStage(): Stage {
  const layer = document.createElement("div");
  layer.className = "demo-stage";
  layer.setAttribute("aria-hidden", "true");
  layer.innerHTML = `<i class="demo-caret"></i><div class="demo-pointer"><i class="demo-ring"></i>${POINTER}</div>`;
  document.body.append(layer);
  const part = (name: string) => {
    const el = layer.querySelector<HTMLElement>(`.${name}`);
    if (!el) throw new Error(`The demo's stage has no ${name}`);
    return el;
  };
  return {
    pointer: part("demo-pointer"),
    ring: part("demo-ring"),
    caret: part("demo-caret"),
    remove: () => layer.remove(),
  };
}

/** The script named something the app does not show: it stops there. */
export class Lost extends Error {}

export function find<T extends HTMLElement = HTMLElement>(selector: string): T {
  const el = document.querySelector<T>(selector);
  if (!el) throw new Lost(`The demo's script found no ${selector}`);
  return el;
}

/** A point inside an element, as fractions of its box. */
export function pointIn(el: Element, fx = 0.5, fy = 0.5): Point {
  const box = el.getBoundingClientRect();
  return { x: box.left + box.width * fx, y: box.top + box.height * fy };
}

/** The write-up's editor. */
export function writeUp(): EditorView {
  const view = EditorView.findFromDOM(find("article .doc-editor .cm-editor"));
  if (!view) throw new Lost("The demo's script found no editor");
  return view;
}

/** Where the write-up holds `text`, at its end. */
export function endOf(view: EditorView, text: string): number {
  const at = view.state.doc.toString().lastIndexOf(text);
  if (at < 0) throw new Lost(`The write-up does not hold "${text}"`);
  return at + text.length;
}

export function pointAt(view: EditorView, pos: number): Point {
  const box = view.coordsAtPos(pos);
  if (!box) throw new Lost("The write-up's line is not drawn");
  return { x: box.left, y: (box.top + box.bottom) / 2 };
}

/**
 * Changes the write-up as a key press does. A key press is an event, which
 * React answers before the next one; the script's changes come from a timer,
 * so React is asked to answer each at once. Left to its own time it would hand
 * the editor a text one change behind, and the editor would take it.
 */
export function edit(change: (view: EditorView) => void): void {
  const view = writeUp();
  flushSync(() => change(view));
}

/** Types into the write-up at its cursor. */
export function typeInWriteUp(text: string): void {
  edit((view) =>
    view.dispatch(view.state.replaceSelection(text), {
      userEvent: "input.type",
      scrollIntoView: true,
    }),
  );
}

/** Gives a field of the app a new value the way typing does, so React hears of it. */
export function setField(field: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const proto =
    field instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(field, value);
  field.dispatchEvent(new Event("input", { bubbles: true }));
}

let ruler: CanvasRenderingContext2D | null = null;

/** Puts the drawn caret after the text of a one-line field. */
export function caretAfter(caret: HTMLElement, field: HTMLInputElement | HTMLTextAreaElement) {
  const style = getComputedStyle(field);
  ruler ??= document.createElement("canvas").getContext("2d");
  let width = 0;
  if (ruler) {
    ruler.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    width = ruler.measureText(field.value).width;
  }
  const box = field.getBoundingClientRect();
  const line = Number.parseFloat(style.lineHeight) || 20;
  caret.style.height = `${line - 4}px`;
  caret.style.translate = `${box.left + Number.parseFloat(style.paddingLeft) + width}px ${
    box.top + Number.parseFloat(style.paddingTop) + 2
  }px`;
  caret.style.visibility = "visible";
}
