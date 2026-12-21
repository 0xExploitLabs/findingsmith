import { EditorState, type Extension, type Transaction } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { type Command, caret, gridSpan, lineEdge, nodeAround, type Span } from "./edges";
import { focusTable } from "./table";
import { cellAtOffset } from "./tableModel";

/**
 * Where the text meets a table. A table is a grid over Markdown that is never
 * on screen, so the text around it keeps three rules: nothing but the grid
 * changes that Markdown, a blank line stays on both sides of it, and the
 * caret is never left on its hidden lines.
 */

/** The grid whose Markdown holds `pos`, its two ends included. */
function gridAt(state: EditorState, pos: number): Span | null {
  const node = nodeAround(state, pos, "Table");
  return node ? gridSpan(state.doc, node) : null;
}

/**
 * Selects the cell that holds the Markdown at `pos`, when that is in a table:
 * text found in a table is edited in its grid, not in the Markdown behind it.
 */
export function focusCellAt(view: EditorView, pos: number): boolean {
  const table = gridAt(view.state, pos);
  if (!table) return false;
  const source = view.state.doc.sliceString(table.from, table.to);
  return focusTable(view, table.from, cellAtOffset(source, pos - table.from), "all");
}

/** The tables a change touches, and those on the line above or below it. */
function tablesNear(tr: Transaction): Span[] {
  const { startState } = tr;
  const { doc } = startState;
  const near = new Map<number, Span>();
  const note = (pos: number) => {
    const table = gridAt(startState, pos);
    if (table) near.set(table.from, table);
  };
  tr.changes.iterChangedRanges((from, to) => {
    const first = doc.lineAt(from);
    const last = doc.lineAt(to);
    note(from);
    note(to);
    if (first.number > 1) note(first.from - 1);
    if (last.number < doc.lines) note(last.to + 1);
  });
  return [...near.values()];
}

/** What a change does to a table: leaves it be, replaces it whole, or cuts into its Markdown. */
function touch(tr: Transaction, table: Span): "kept" | "replaced" | "cut" {
  let result: "kept" | "replaced" | "cut" = "kept";
  tr.changes.iterChangedRanges((from, to) => {
    if (from <= table.from && to >= table.to) result = "replaced";
    else if (to > table.from && from < table.to) result = "cut";
  });
  return result;
}

/** The blank lines a change took from around a table, to put back. */
interface Repair {
  /** Places where text now shares a line with the table, to move off it. */
  splits: number[];
  /** Lines of the new text to put a blank line under. */
  gaps: Set<number>;
}

/**
 * Notes what sets a table apart again after a change beside it. Text put on
 * the blank line above or below a table is set apart on its far side too, so
 * it is a paragraph of its own and not the start or end of the next one.
 */
function setApart(tr: Transaction, table: Span, repair: Repair) {
  const { newDoc, changes } = tr;
  const { doc } = tr.startState;
  const filled = (number: number) =>
    number >= 1 && number <= newDoc.lines && newDoc.line(number).text.trim() !== "";

  const from = changes.mapPos(table.from, 1);
  const head = newDoc.lineAt(from);
  if (from > head.from) repair.splits.push(from);
  else if (filled(head.number - 1)) {
    repair.gaps.add(head.number - 1);
    const above = table.from > 0 ? doc.lineAt(table.from - 1) : null;
    const first = above?.length === 0 ? newDoc.lineAt(changes.mapPos(above.from, -1)) : null;
    if (first && filled(first.number - 1)) repair.gaps.add(first.number - 1);
  }

  const to = changes.mapPos(table.to, -1);
  const tail = newDoc.lineAt(to);
  if (to < tail.to) repair.splits.push(to);
  else if (filled(tail.number + 1)) {
    repair.gaps.add(tail.number);
    const below = table.to < doc.length ? doc.lineAt(table.to + 1) : null;
    const last = below?.length === 0 ? newDoc.lineAt(changes.mapPos(below.to, 1)) : null;
    if (last && filled(last.number + 1)) repair.gaps.add(last.number);
  }
}

/**
 * A change that would cut into a table is refused. One that would put text
 * against its first or last line gets the blank line a table needs on both
 * sides, without which the text would become a row or undo the table.
 */
const keepTablesWhole = EditorState.transactionFilter.of((tr) => {
  if (!tr.docChanged || tr.isUserEvent("undo") || tr.isUserEvent("redo")) return tr;
  const repair: Repair = { splits: [], gaps: new Set() };
  for (const table of tablesNear(tr)) {
    const touched = touch(tr, table);
    // Search and replace is the one edit made to the Markdown itself: the grid redraws from it.
    if (touched === "cut" && !tr.isUserEvent("input.replace")) return [];
    if (touched === "kept") setApart(tr, table, repair);
  }
  if (repair.splits.length === 0 && repair.gaps.size === 0) return tr;
  return [
    tr,
    {
      changes: [
        ...repair.splits.map((from) => ({ from, insert: "\n\n" })),
        // At the start of the line below, so a caret at the end of this one stays on it.
        ...[...repair.gaps].map((number) => ({
          from: tr.newDoc.line(number + 1).from,
          insert: "\n",
        })),
      ],
      sequential: true,
    },
  ];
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
    const table = head === null ? null : gridAt(view.state, head);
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
  const table = gridAt(state, forward ? state.doc.line(beside).from : state.doc.line(beside).to);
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
  const edge = lineEdge(state, false);
  if (!edge) return false;
  const { line, beside: above } = edge;
  const table = gridAt(state, above.to);
  if (table && line.length === 0) {
    const last = line.number === state.doc.lines;
    if (last || state.doc.line(line.number + 1).length === 0) {
      view.dispatch({
        changes: { from: above.to, to: line.to },
        selection: { anchor: above.to },
        userEvent: "delete.backward",
      });
    }
    focusTable(view, table.from, "last", "end");
    return true;
  }
  if (table) return focusTable(view, table.from, "last", "end");
  // Text under the blank line: there is nothing between it and the table to delete.
  if (line.length === 0 || above.length > 0 || line.number < 3) return false;
  const beyond = gridAt(state, state.doc.line(line.number - 2).to);
  return beyond ? focusTable(view, beyond.from, "last", "end") : false;
};

/** Delete on the line above a table: the mirror of Backspace under it, into the first cell. */
const deleteAboveTable: Command = (view) => {
  const { state } = view;
  const edge = lineEdge(state, true);
  if (!edge) return false;
  const { line, beside: below } = edge;
  const table = gridAt(state, below.from);
  if (table && line.length === 0) {
    const spare = line.number === 1 || state.doc.line(line.number - 1).length === 0;
    if (spare) {
      view.dispatch({ changes: { from: line.from, to: below.from }, userEvent: "delete.forward" });
    }
    focusTable(view, spare ? line.from : table.from, "first", "start");
    return true;
  }
  if (table) return focusTable(view, table.from, "first", "start");
  // On the blank line under a table, the text below cannot come up to it: nothing to delete.
  if (line.length === 0) {
    return below.length > 0 && line.number > 1 && gridAt(state, line.from - 1) !== null;
  }
  // Text above the blank line: there is nothing between it and the table to delete.
  if (below.length > 0 || line.number + 2 > state.doc.lines) return false;
  const beyond = gridAt(state, state.doc.line(line.number + 2).from);
  return beyond ? focusTable(view, beyond.from, "first", "start") : false;
};

export function tableEdges(): Extension {
  return [
    keepTablesWhole,
    enterTables,
    keymap.of([
      { key: "ArrowDown", run: (view) => stepIntoTable(view, true) },
      { key: "ArrowUp", run: (view) => stepIntoTable(view, false) },
      { key: "Backspace", run: backspaceUnderTable },
      { key: "Delete", run: deleteAboveTable },
    ]),
  ];
}
