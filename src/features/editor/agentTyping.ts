import { syntaxTree } from "@codemirror/language";
import {
  Annotation,
  type EditorState,
  type Range,
  StateEffect,
  StateField,
} from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, WidgetType } from "@codemirror/view";
import { sectionSpan } from "../../markdown/sections";
import type { SectionWriting, WritingSource } from "../../state/agents";
import { reducedMotion } from "../../ui/motion";
import { scrollParent } from "../../ui/scroll";
import type { Span } from "./edges";
import { dispatchInPlace } from "./holdPlace";

/**
 * An agent's text, shown as if it were being typed. The document holds all of
 * it from the start, so saving, the PDF and a reload never see a part of it:
 * what is not on show yet is only hidden, by a decoration that shrinks.
 */

/** Marks text that came in through the editor's `value`, not from a hand on this editor. */
export const fromValue = Annotation.define<true>();

/** The agent's caret, with its name on it. */
class CaretWidget extends WidgetType {
  constructor(readonly name: string) {
    super();
  }
  eq(other: CaretWidget) {
    return other.name === this.name;
  }
  toDOM() {
    const caret = document.createElement("span");
    caret.className = "cm-agent-caret";
    // The status line says who writes and what: a reader is not told of it at every letter.
    caret.setAttribute("aria-hidden", "true");
    const name = document.createElement("span");
    name.className = "cm-agent-name";
    name.textContent = this.name;
    caret.append(name);
    return caret;
  }
}

/** A table or an image is drawn whole or not at all: the text is shown up to its end once it is reached. */
function past(state: EditorState, pos: number): number {
  for (let node = syntaxTree(state).resolveInner(pos, -1); node.parent; node = node.parent) {
    if ((node.name === "Table" || node.name === "Image") && node.from < pos) {
      return node.name === "Table" ? state.doc.lineAt(node.to).to : node.to;
    }
  }
  // Never between the two halves of one character.
  return /[\uDC00-\uDFFF]/.test(state.sliceDoc(pos, pos + 1)) ? pos + 1 : pos;
}

interface Typing {
  sections: SectionWriting[];
  /** What is not on show. */
  hidden: Span[];
  decorations: DecorationSet;
}

const NOTHING: Typing = { sections: [], hidden: [], decorations: Decoration.none };

function hide(state: EditorState, sections: SectionWriting[]): Typing {
  if (sections.length === 0) return NOTHING;
  const text = state.doc.toString();
  const hidden: Span[] = [];
  const decorations: Range<Decoration>[] = [];
  for (const { title, shown, by } of sections) {
    // Not there: the text has not arrived yet, or the tester has changed the heading.
    const span = sectionSpan(text, title);
    if (!span) continue;
    const at = span.from + Math.floor((span.to - span.from) * shown);
    const from = shown > 0 ? Math.min(span.to, past(state, at)) : at;
    const widget = by === null ? undefined : new CaretWidget(by);
    if (from < span.to) {
      hidden.push({ from, to: span.to });
      decorations.push(Decoration.replace({ widget }).range(from, span.to));
    } else if (widget) decorations.push(Decoration.widget({ widget, side: 1 }).range(from));
  }
  return { sections, hidden, decorations: Decoration.set(decorations, true) };
}

const setSections = StateEffect.define<SectionWriting[]>();

/** What is being typed in this document. The tester's own edit shows the rest at once. */
export const agentTyping = StateField.define<Typing>({
  create: () => NOTHING,
  update(value, tr) {
    if (tr.docChanged && !tr.annotation(fromValue)) return NOTHING;
    let { sections } = value;
    for (const e of tr.effects) if (e.is(setSections)) sections = e.value;
    return sections === value.sections && !tr.docChanged ? value : hide(tr.state, sections);
  },
  provide: (f) => EditorView.decorations.from(f, (value) => value.decorations),
});

/** Leaves out the decorations of text that is not on show: a table there would still be drawn. */
export function onShow(state: EditorState, decorations: DecorationSet): DecorationSet {
  const { hidden } = state.field(agentTyping);
  if (hidden.length === 0) return decorations;
  return decorations.update({
    filter: (from) => !hidden.some((h) => from >= h.from && from <= h.to),
  });
}

/** Where the line that is written stands in the view, as parts of its height: it is moved only when it leaves this. */
const HIGH = 0.15;
const LOW = 0.7;
/** How long the view takes to come most of the way, in milliseconds. */
const GLIDE = 90;

function keepInView(view: EditorView, pos: number, elapsed: number): void {
  const scroller = scrollParent(view.dom);
  const { top, height } = scroller.getBoundingClientRect();
  const line = view.lineBlockAt(pos);
  const y = view.documentTop + line.bottom - top;
  const off = Math.max(0, y - height * LOW) + Math.min(0, y - height * HIGH);
  if (Math.abs(off) < 1) return;
  scroller.scrollTop += reducedMotion() ? off : off * (1 - Math.exp(-elapsed / GLIDE));
}

/** Turns the name to the caret's other side where it would run out of the column. */
function placeName(view: EditorView): void {
  for (const caret of view.contentDOM.querySelectorAll<HTMLElement>(".cm-agent-caret")) {
    const width = caret.firstElementChild?.clientWidth ?? 0;
    const room = view.contentDOM.getBoundingClientRect().right - caret.getBoundingClientRect().left;
    caret.toggleAttribute("data-left", room < width);
  }
}

/** Plays what `source` says is being written into the editor. Returns what stops it. */
export function playWriting(view: EditorView, source: WritingSource): () => void {
  let frame = 0;
  let before = 0;
  const play = () => {
    cancelAnimationFrame(frame);
    const now = performance.now();
    const elapsed = frame ? now - before : 16;
    before = now;
    frame = 0;
    const writing = source.read();
    // With reduced motion nothing is typed, but the view still goes to what was written.
    const sections = reducedMotion() ? [] : writing;
    if (sections.length > 0 || view.state.field(agentTyping).sections.length > 0) {
      const spec = { effects: setSections.of(sections) };
      if (source.following()) view.dispatch(spec);
      else dispatchInPlace(view, spec);
      placeName(view);
    }
    if (writing.length === 0) return;
    const current = writing.find((s) => s.by !== null);
    const span = current && sectionSpan(view.state.doc.toString(), current.title);
    if (span && source.following()) {
      const hidden = view.state.field(agentTyping).hidden.find((h) => h.to === span.to);
      keepInView(view, reducedMotion() ? span.from : (hidden?.from ?? span.to), elapsed);
    }
    frame = requestAnimationFrame(play);
  };
  play();
  const unsubscribe = source.subscribe(play);
  return () => {
    unsubscribe();
    cancelAnimationFrame(frame);
  };
}
