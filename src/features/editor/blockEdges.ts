import { isolateHistory } from "@codemirror/commands";
import { syntaxTree } from "@codemirror/language";
import type { EditorState, Extension, Line } from "@codemirror/state";
import { type EditorView, keymap } from "@codemirror/view";
import type { SyntaxNode } from "@lezer/common";
import { type Command, caret, lineEdge, nodeAround, type Span } from "./edges";
import { tableEdges } from "./tableEdges";

/**
 * What the keys do where the text meets a block: a table, a code block, an
 * image, a rule, a heading, a quote, a list. One rule holds for all of them:
 * Backspace and Delete never eat into a block's Markdown from outside it. At
 * a block's edge they remove an empty line, step into the block, or take the
 * block away whole, and each is one undo step. The rules for tables, which have
 * a grid of their own, are in `tableEdges`.
 */

/* ── Code blocks ─────────────────────────────────────────────────── */

interface Fenced {
  /** The line of the opening fence. */
  open: Line;
  /** The line of the closing fence, when the block has one. */
  close: Line | null;
  from: number;
  to: number;
}

/** The fenced code block that `line` opens or closes, and which of the two it does. */
function fenceOn(state: EditorState, line: Line): (Fenced & { role: "open" | "close" }) | null {
  const node = nodeAround(state, line.from, "FencedCode");
  if (!node) return null;
  const open = state.doc.lineAt(node.from);
  const last = state.doc.lineAt(node.to);
  const mark = node.lastChild;
  const closed = last.number > open.number && mark?.name === "CodeMark" && mark.from > open.to;
  const block = { open, close: closed ? last : null, from: node.from, to: node.to };
  if (line.number === open.number) return { ...block, role: "open" };
  if (closed && line.number === last.number) return { ...block, role: "close" };
  return null;
}

/** How many lines of code a block holds, between its fences or down to the end of the document. */
function codeLines(state: EditorState, block: Fenced): number {
  return (block.close?.number ?? state.doc.lines + 1) - block.open.number - 1;
}

/** Whether a block holds no code: no line of it, or one empty line. */
function isEmptyBlock(state: EditorState, block: Fenced): boolean {
  const lines = codeLines(state, block);
  return lines === 0 || (lines === 1 && state.doc.line(block.open.number + 1).length === 0);
}

/** Takes a whole block out as an undo step of its own: one undo brings back the block and no more. */
function remove(view: EditorView, block: Span, userEvent: string): true {
  view.dispatch({
    changes: { from: block.from, to: block.to },
    selection: { anchor: block.from },
    userEvent,
    annotations: isolateHistory.of("full"),
  });
  return true;
}

function moveTo(view: EditorView, anchor: number): true {
  view.dispatch({ selection: { anchor }, scrollIntoView: true });
  return true;
}

/** Where a block's code starts and ends; on its opening fence when it holds none. */
function codeEdges(state: EditorState, block: Fenced): Span {
  const lines = codeLines(state, block);
  if (lines < 1) return { from: block.open.to, to: block.open.to };
  return {
    from: state.doc.line(block.open.number + 1).from,
    to: state.doc.line(block.open.number + lines).to,
  };
}

/**
 * Backspace never joins a line onto a fence, which would undo the block and
 * turn what follows into code. After a block, an empty line goes and the
 * caret lands at the end of the code; at the start of an empty block, the
 * block goes; anywhere else at a fence, the caret stays or steps back.
 */
const backspaceAtFence: Command = (view) => {
  const { state } = view;
  const edge = lineEdge(state, false);
  if (!edge) return false;
  const { line, beside: above } = edge;
  const before = fenceOn(state, above);
  const here = fenceOn(state, line);
  if (before?.role === "close") {
    const anchor = codeEdges(state, before).to;
    if (line.length > 0) return moveTo(view, anchor);
    view.dispatch({
      changes: { from: above.to, to: line.to },
      selection: { anchor },
      userEvent: "delete.backward",
    });
    return true;
  }
  if (before?.role === "open") {
    return isEmptyBlock(state, before) ? remove(view, before, "delete.backward") : true;
  }
  if (here?.role === "close") return moveTo(view, above.to);
  if (here?.role === "open" && above.length > 0) return moveTo(view, above.to);
  return false;
};

/** Delete at a fence: the mirror of Backspace there. */
const deleteAtFence: Command = (view) => {
  const { state } = view;
  const edge = lineEdge(state, true);
  if (!edge) return false;
  const { line, beside: below } = edge;
  const after = fenceOn(state, below);
  const here = fenceOn(state, line);
  if (after?.role === "open" && !here) {
    const anchor = codeEdges(state, after).from;
    if (line.length > 0) return moveTo(view, anchor);
    const removed = below.from - line.from;
    view.dispatch({
      changes: { from: line.from, to: below.from },
      selection: { anchor: anchor - removed },
      userEvent: "delete.forward",
    });
    return true;
  }
  if (after?.role === "close") {
    return isEmptyBlock(state, after) ? remove(view, after, "delete.forward") : true;
  }
  if (here?.role === "open") return true;
  if (here?.role === "close" && below.length > 0) return moveTo(view, below.from);
  return false;
};

/**
 * A code block that ends the document, or starts it, has no line to arrow
 * out onto: the arrow key adds one.
 */
function stepOutOfBlock(view: EditorView, forward: boolean): boolean {
  const { state } = view;
  const head = caret(state);
  if (head === null) return false;
  const line = state.doc.lineAt(head);
  if (line.number !== (forward ? state.doc.lines : 1)) return false;
  if (fenceOn(state, line)?.role !== (forward ? "close" : "open")) return false;
  const at = forward ? state.doc.length : 0;
  view.dispatch({
    changes: { from: at, insert: "\n" },
    selection: { anchor: forward ? at + 1 : 0 },
    scrollIntoView: true,
    userEvent: "input",
  });
  return true;
}

/* ── Images and rules ────────────────────────────────────────────── */

/**
 * An image or a rule goes whole: Backspace straight after it, or Delete
 * straight before it, removes it in one step instead of breaking its Markdown
 * one character at a time.
 */
function removeLeaf(view: EditorView, forward: boolean): boolean {
  const { state } = view;
  const head = caret(state);
  if (head === null) return false;
  for (
    let node: SyntaxNode | null = syntaxTree(state).resolveInner(head, forward ? 1 : -1);
    node && (forward ? node.from : node.to) === head;
    node = node.parent
  ) {
    if (node.name !== "Image" && node.name !== "HorizontalRule") continue;
    return remove(view, node, forward ? "delete.forward" : "delete.backward");
  }
  return false;
}

/* ── Headings, quotes and lists ──────────────────────────────────── */

/** Where a heading's text starts, when `line` is a heading. */
function headingText(state: EditorState, line: Line): number | null {
  const mark = /^ {0,3}#{1,6}[ \t]+/.exec(line.text);
  if (!mark) return null;
  for (
    let node: SyntaxNode | null = syntaxTree(state).resolveInner(line.from, 1);
    node;
    node = node.parent
  ) {
    if (node.name.startsWith("ATXHeading")) return line.from + mark[0].length;
  }
  return null;
}

/** Backspace at the start of a heading's text makes it a paragraph, in one press. */
const backspaceInHeading: Command = (view) => {
  const { state } = view;
  const head = caret(state);
  if (head === null) return false;
  const line = state.doc.lineAt(head);
  if (headingText(state, line) !== head) return false;
  view.dispatch({ changes: { from: line.from, to: head }, userEvent: "delete.backward" });
  return true;
};

/**
 * Enter at the start of a heading's text moves the heading down a line. It
 * does not leave an empty heading behind with the text under it.
 */
const enterBeforeHeading: Command = (view) => {
  const { state } = view;
  const head = caret(state);
  if (head === null) return false;
  const line = state.doc.lineAt(head);
  if (headingText(state, line) !== head || head === line.to) return false;
  view.dispatch({
    changes: { from: line.from, insert: "\n" },
    selection: { anchor: head + 1 },
    scrollIntoView: true,
    userEvent: "input",
  });
  return true;
};

const EMPTY_QUOTE = /^(?:> ?)+$/;
const EMPTY_ITEM = /^(?:[-*+]|\d+[.)])[ \t]+(?:\[[ xX]\][ \t]*)?$/;

/**
 * Enter on an empty quote line, or an empty item of a list that is not nested,
 * ends the quote or the list. A blank line is left behind: Markdown reads text
 * typed straight under a quote or an item as more of it.
 */
const enterEndsMarkup: Command = (view) => {
  const { state } = view;
  const head = caret(state);
  if (head === null) return false;
  const line = state.doc.lineAt(head);
  const inside = EMPTY_QUOTE.test(line.text)
    ? "Blockquote"
    : EMPTY_ITEM.test(line.text)
      ? "ListItem"
      : null;
  if (!inside || !nodeAround(state, line.from, inside)) return false;
  const apart = line.number === 1 || state.doc.line(line.number - 1).length === 0;
  view.dispatch({
    changes: { from: line.from, to: line.to, insert: apart ? "" : "\n" },
    selection: { anchor: apart ? line.from : line.from + 1 },
    scrollIntoView: true,
    userEvent: "input",
  });
  return true;
};

const ITEM_MARK = /^[ \t]*(?:[-*+]|\d+[.)])[ \t]+(?:\[[ xX]\][ \t]+)?/;
const QUOTE_MARK = /^(?:> ?)+/;

/**
 * Delete at the end of a list item or a quoted line joins the next one onto
 * it without that line's marker: "- one" and "- two" become "- onetwo".
 */
const deleteJoinsMarkup: Command = (view) => {
  const { state } = view;
  const edge = lineEdge(state, true);
  if (!edge) return false;
  const { line, beside: below } = edge;
  const mark =
    ITEM_MARK.test(line.text) && nodeAround(state, below.from, "ListItem")
      ? ITEM_MARK.exec(below.text)
      : QUOTE_MARK.test(line.text) && nodeAround(state, line.from, "Blockquote")
        ? QUOTE_MARK.exec(below.text)
        : null;
  if (!mark) return false;
  view.dispatch({
    changes: { from: line.to, to: below.from + mark[0].length },
    userEvent: "delete.forward",
  });
  return true;
};

export function blockEdges(): Extension {
  return [
    // First, so that at a table's edge its rule is the one that runs.
    tableEdges(),
    keymap.of([
      { key: "ArrowDown", run: (view) => stepOutOfBlock(view, true) },
      { key: "ArrowUp", run: (view) => stepOutOfBlock(view, false) },
      { key: "Backspace", run: backspaceAtFence },
      { key: "Backspace", run: (view) => removeLeaf(view, false) },
      { key: "Backspace", run: backspaceInHeading },
      { key: "Delete", run: deleteAtFence },
      { key: "Delete", run: (view) => removeLeaf(view, true) },
      { key: "Delete", run: deleteJoinsMarkup },
      { key: "Enter", run: enterBeforeHeading },
      { key: "Enter", run: enterEndsMarkup },
    ]),
  ];
}
