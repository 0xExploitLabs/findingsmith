import { isolateHistory } from "@codemirror/commands";
import { syntaxTree } from "@codemirror/language";
import { EditorState, type Extension, type Line, type TransactionSpec } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import type { SyntaxNode } from "@lezer/common";
import { focusTable } from "./table";

/**
 * What the keys do where the text meets a block: a table, a code block, an
 * image, a rule, a heading, a quote, a list. One rule holds for all of them:
 * Backspace and Delete never eat into a block's Markdown from outside it. At
 * a block's edge they remove an empty line, step into the block, or take the
 * block away whole, and each is one undo step.
 */

type Command = (view: EditorView) => boolean;

interface Span {
  from: number;
  to: number;
}

/** The node of the given name around `pos`, looked for on both sides of it. */
function nodeAround(state: EditorState, pos: number, name: string): SyntaxNode | null {
  for (const side of [-1, 1] as const) {
    for (
      let node: SyntaxNode | null = syntaxTree(state).resolveInner(pos, side);
      node;
      node = node.parent
    ) {
      if (node.name === name) return node;
    }
  }
  return null;
}

/** The caret, when the selection is one caret and not a range. */
function caret(state: EditorState): number | null {
  const { main, ranges } = state.selection;
  return ranges.length === 1 && main.empty ? main.head : null;
}

/* ── Tables ──────────────────────────────────────────────────────── */

/**
 * The table shown as a grid whose Markdown holds `pos`, its two ends included.
 * A table inside a list or a quote stays Markdown and is not one of these.
 */
function tableAt(state: EditorState, pos: number): Span | null {
  const node = nodeAround(state, pos, "Table");
  if (!node || state.doc.lineAt(node.from).from !== node.from) return null;
  return { from: node.from, to: state.doc.lineAt(node.to).to };
}

/**
 * Selects the cell that holds the Markdown at `pos`, when that is in a table:
 * text found in a table is edited in its grid, not in the Markdown behind it.
 */
export function focusCellAt(view: EditorView, pos: number): boolean {
  const { state } = view;
  const table = tableAt(state, pos);
  if (!table) return false;
  const line = state.doc.lineAt(pos);
  // The heading row, the line of dashes under it, then one line a row.
  const row = Math.max(0, line.number - state.doc.lineAt(table.from).number - 1);
  const bars = line.text.slice(0, pos - line.from).match(/(?<!\\)\|/g)?.length ?? 0;
  const column = Math.max(0, bars - (line.text.trimStart().startsWith("|") ? 1 : 0));
  return focusTable(view, table.from, [row, column], "all");
}

/**
 * A table's Markdown is never on screen, so nothing but its grid may change
 * it. A change that would cut into a table is refused. One that would put
 * text against its first or last line gets the blank line a table needs on
 * both sides, without which the text would become a row or undo the table;
 * text put on that blank line is set apart from the paragraph beyond it too.
 */
const keepTablesWhole = EditorState.transactionFilter.of((tr) => {
  if (!tr.docChanged || tr.isUserEvent("undo") || tr.isUserEvent("redo")) return tr;
  const { startState, newDoc } = tr;
  const { doc } = startState;
  const near = new Map<number, Span>();
  const note = (pos: number) => {
    const table = tableAt(startState, pos);
    if (table) near.set(table.from, table);
  };
  // Tables a change touches, and those on the line above or below it.
  tr.changes.iterChangedRanges((from, to) => {
    const first = doc.lineAt(from);
    const last = doc.lineAt(to);
    note(from);
    note(to);
    if (first.number > 1) note(first.from - 1);
    if (last.number < doc.lines) note(last.to + 1);
  });
  if (near.size === 0) return tr;

  const filled = (number: number) =>
    number >= 1 && number <= newDoc.lines && newDoc.line(number).text.trim() !== "";
  /** Text on a table's own line, to move off it. */
  const splits: number[] = [];
  /** Lines of the new text to put a blank line under. */
  const gaps = new Set<number>();
  for (const table of near.values()) {
    let replaced = false;
    let cut = false;
    tr.changes.iterChangedRanges((from, to) => {
      if (from <= table.from && to >= table.to) replaced = true;
      else if (to > table.from && from < table.to) cut = true;
    });
    if (cut) return [];
    if (replaced) continue;
    const from = tr.changes.mapPos(table.from, 1);
    const head = newDoc.lineAt(from);
    if (from > head.from) splits.push(from);
    else if (filled(head.number - 1)) {
      gaps.add(head.number - 1);
      // The blank line above took the text: that text starts a paragraph of its own.
      const above = table.from > 0 ? doc.lineAt(table.from - 1) : null;
      const first = above?.length === 0 ? newDoc.lineAt(tr.changes.mapPos(above.from, -1)) : null;
      if (first && filled(first.number - 1)) gaps.add(first.number - 1);
    }
    const to = tr.changes.mapPos(table.to, -1);
    const tail = newDoc.lineAt(to);
    if (to < tail.to) splits.push(to);
    else if (filled(tail.number + 1)) {
      gaps.add(tail.number);
      const below = table.to < doc.length ? doc.lineAt(table.to + 1) : null;
      const last = below?.length === 0 ? newDoc.lineAt(tr.changes.mapPos(below.to, 1)) : null;
      if (last && filled(last.number + 1)) gaps.add(last.number);
    }
  }
  if (splits.length === 0 && gaps.size === 0) return tr;
  const repair: TransactionSpec = {
    changes: [
      ...splits.map((from) => ({ from, insert: "\n\n" })),
      // At the start of the line below, so a caret at the end of this one stays on it.
      ...[...gaps].map((number) => ({ from: newDoc.line(number + 1).from, insert: "\n" })),
    ],
    sequential: true,
  };
  return [tr, repair];
});

/**
 * The text caret never rests on a table's own lines, where it could not be
 * seen and typing would have nowhere to go: arriving at a table's edge, by an
 * arrow key or a click beside it, puts the caret in the nearest cell.
 */
const enterTables = EditorView.updateListener.of((update) => {
  if (!update.selectionSet && !update.docChanged && !update.focusChanged) return;
  const { view } = update;
  // After the key or click that brought the caret here has finished.
  requestAnimationFrame(() => {
    const head = view.hasFocus ? caret(view.state) : null;
    const table = head === null ? null : tableAt(view.state, head);
    if (!table) return;
    if (head === table.from) focusTable(view, table.from, "first", "start");
    else focusTable(view, table.from, "last", "end");
  });
});

/** Arrow up and down walk from the text into a table instead of jumping over it. */
function stepIntoTable(view: EditorView, forward: boolean): boolean {
  const { state } = view;
  const head = caret(state);
  if (head === null) return false;
  const here = state.doc.lineAt(head);
  const moved = view.moveVertically(state.selection.main, forward).head;
  if (state.doc.lineAt(moved).number === here.number) return false;
  const beside = forward ? here.number + 1 : here.number - 1;
  if (beside < 1 || beside > state.doc.lines) return false;
  const table = tableAt(state, forward ? state.doc.line(beside).from : state.doc.line(beside).to);
  return table ? focusTable(view, table.from, forward ? "first" : "last-row", "end") : false;
}

/**
 * Backspace on the line under a table. An empty line goes, unless it is the
 * blank line the table needs before the text that follows, and the caret
 * lands at the end of the last cell. From the start of a line of text, only
 * the caret moves there.
 */
const backspaceUnderTable: Command = (view) => {
  const { state } = view;
  const head = caret(state);
  if (head === null) return false;
  const line = state.doc.lineAt(head);
  if (head !== line.from || line.number === 1) return false;
  const above = state.doc.line(line.number - 1);
  let table = tableAt(state, above.to);
  if (table && line.length === 0) {
    const last = line.number === state.doc.lines;
    if (last || state.doc.line(line.number + 1).length === 0) {
      view.dispatch({
        changes: { from: above.to, to: line.to },
        selection: { anchor: above.to },
        userEvent: "delete.backward",
      });
    }
  } else if (!table && line.length > 0 && above.length === 0 && line.number > 2) {
    // Text under the blank line: there is nothing between it and the table to delete.
    table = tableAt(state, state.doc.line(line.number - 2).to);
  }
  return table ? focusTable(view, table.from, "last", "end") : false;
};

/** Delete on the line above a table: the mirror of Backspace under it, into the first cell. */
const deleteAboveTable: Command = (view) => {
  const { state } = view;
  const head = caret(state);
  if (head === null) return false;
  const line = state.doc.lineAt(head);
  if (head !== line.to || line.number === state.doc.lines) return false;
  const below = state.doc.line(line.number + 1);
  let table = tableAt(state, below.from);
  if (table && line.length === 0) {
    if (line.number === 1 || state.doc.line(line.number - 1).length === 0) {
      view.dispatch({ changes: { from: line.from, to: below.from }, userEvent: "delete.forward" });
      table = { from: line.from, to: table.to - 1 };
    }
  } else if (!table && line.length === 0) {
    // On the blank line under a table, the text below cannot come up to it: nothing to delete.
    return below.length > 0 && line.number > 1 && !!tableAt(state, line.from - 1);
  } else if (!table && below.length === 0 && line.number + 2 <= state.doc.lines) {
    table = tableAt(state, state.doc.line(line.number + 2).from);
  }
  return table ? focusTable(view, table.from, "first", "start") : false;
};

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
  const head = caret(state);
  if (head === null) return false;
  const line = state.doc.lineAt(head);
  if (head !== line.from || line.number === 1) return false;
  const above = state.doc.line(line.number - 1);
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
  const head = caret(state);
  if (head === null) return false;
  const line = state.doc.lineAt(head);
  if (head !== line.to || line.number === state.doc.lines) return false;
  const below = state.doc.line(line.number + 1);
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
  const head = caret(state);
  if (head === null) return false;
  const line = state.doc.lineAt(head);
  if (head !== line.to || line.number === state.doc.lines) return false;
  const below = state.doc.line(line.number + 1);
  const mark =
    ITEM_MARK.test(line.text) && nodeAround(state, below.from, "ListItem")
      ? ITEM_MARK.exec(below.text)
      : QUOTE_MARK.test(line.text)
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
    keepTablesWhole,
    enterTables,
    keymap.of([
      { key: "ArrowDown", run: (view) => stepIntoTable(view, true) || stepOutOfBlock(view, true) },
      { key: "ArrowUp", run: (view) => stepIntoTable(view, false) || stepOutOfBlock(view, false) },
      { key: "Backspace", run: backspaceUnderTable },
      { key: "Backspace", run: backspaceAtFence },
      { key: "Backspace", run: (view) => removeLeaf(view, false) },
      { key: "Backspace", run: backspaceInHeading },
      { key: "Delete", run: deleteAboveTable },
      { key: "Delete", run: deleteAtFence },
      { key: "Delete", run: (view) => removeLeaf(view, true) },
      { key: "Delete", run: deleteJoinsMarkup },
      { key: "Enter", run: enterBeforeHeading },
      { key: "Enter", run: enterEndsMarkup },
    ]),
  ];
}
