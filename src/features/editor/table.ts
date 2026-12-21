import { isolateHistory, redo, undo } from "@codemirror/commands";
import { markdownLanguage } from "@codemirror/lang-markdown";
import { type EditorView, WidgetType } from "@codemirror/view";
import type { SyntaxNode } from "@lezer/common";
import {
  addColumn,
  addRow,
  parseTable,
  removeColumn,
  removeRow,
  serializeTable,
  type TableData,
} from "./tableModel";

/**
 * A table is always shown as a grid whose cells are edited in place: the pipes
 * of its Markdown are never on screen. Every edit rewrites the table's Markdown
 * in the document, so undo, saving and the PDF all see ordinary Markdown.
 */

interface Mounted {
  source: string;
  data: TableData;
  /** The cell that last had the caret, for the row and column buttons. */
  at: [row: number, column: number];
}

const mounted = new WeakMap<HTMLElement, Mounted>();

const ICONS = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  row: '<path d="M3 5h18M3 19h18M9 12h6"/>',
  column: '<path d="M5 3v18M19 3v18M9 12h6"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
};

function icon(inner: string): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}

function cellAt(wrap: HTMLElement, r: number, c: number): HTMLElement | null {
  return wrap.querySelector<HTMLElement>(`[data-r="${r}"][data-c="${c}"]`);
}

function caretTo(cell: HTMLElement, where: "start" | "end" | "all") {
  cell.focus();
  const range = document.createRange();
  range.selectNodeContents(cell);
  if (where !== "all") range.collapse(where === "start");
  const selection = getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

/** Where the caret is inside a cell, as "at the start" and "at the end". */
function caretEdges(cell: HTMLElement): { start: boolean; end: boolean } {
  const selection = getSelection();
  if (!selection?.rangeCount || !selection.isCollapsed) return { start: false, end: false };
  const before = document.createRange();
  before.selectNodeContents(cell);
  before.setEnd(selection.focusNode ?? cell, selection.focusOffset);
  const offset = before.toString().length;
  return { start: offset === 0, end: offset >= (cell.textContent ?? "").length };
}

/** The live preview's look for each kind of inline Markdown. */
const INLINE_CLASS: Record<string, string> = {
  InlineCode: "cm-lp-code",
  Emphasis: "cm-lp-em",
  StrongEmphasis: "cm-lp-strong",
  Strikethrough: "cm-lp-strike",
  Link: "cm-lp-link",
};
const MARKS = new Set([
  "CodeMark",
  "EmphasisMark",
  "StrikethroughMark",
  "LinkMark",
  "URL",
  "LinkTitle",
]);

/**
 * Sets a cell's text as the live preview shows it: code, emphasis and links
 * styled, their marks in spans that are hidden until the cell has the caret.
 * Every character stays in the cell, so its text is still the Markdown and a
 * caret offset in it is an offset in the Markdown.
 */
function paint(cell: HTMLElement, text: string) {
  const add = (parent: Node, node: SyntaxNode, from: number, to: number) => {
    let at = from;
    for (let child = node.firstChild; child; child = child.nextSibling) {
      if (child.from > at) parent.appendChild(document.createTextNode(text.slice(at, child.from)));
      // Only the marks of inline Markdown hide: a URL alone is an autolink, a fence stays text.
      const mark = MARKS.has(child.name) && node.name in INLINE_CLASS;
      const cls = mark ? "cm-lp-tmark" : INLINE_CLASS[child.name];
      if (cls) {
        const span = document.createElement("span");
        span.className = cls;
        parent.appendChild(span);
        if (mark) span.textContent = text.slice(child.from, child.to);
        else add(span, child, child.from, child.to);
      } else add(parent, child, child.from, child.to);
      at = child.to;
    }
    if (to > at) parent.appendChild(document.createTextNode(text.slice(at, to)));
  };
  const fragment = document.createDocumentFragment();
  add(fragment, markdownLanguage.parser.parse(text).topNode, 0, text.length);
  cell.replaceChildren(fragment);
}

/** The selection inside a cell as character offsets, which survive painting it again. */
function selectionIn(cell: HTMLElement): [number, number] | null {
  const selection = getSelection();
  if (!selection?.rangeCount || !cell.contains(selection.anchorNode)) return null;
  const offset = (node: Node | null, at: number) => {
    const range = document.createRange();
    range.selectNodeContents(cell);
    range.setEnd(node ?? cell, at);
    return range.toString().length;
  };
  return [
    offset(selection.anchorNode, selection.anchorOffset),
    offset(selection.focusNode, selection.focusOffset),
  ];
}

function select(cell: HTMLElement, [anchor, focus]: [number, number]) {
  const point = (target: number): [Node, number] => {
    const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
    let left = target;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const length = node.textContent?.length ?? 0;
      if (left <= length) return [node, left];
      left -= length;
    }
    return [cell, cell.childNodes.length];
  };
  getSelection()?.setBaseAndExtent(...point(anchor), ...point(focus));
}

function readCells(wrap: HTMLElement, data: TableData): TableData {
  return {
    align: data.align,
    rows: data.rows.map((cells, r) =>
      cells.map((_, c) => (cellAt(wrap, r, c)?.textContent ?? "").replace(/\s*\n\s*/g, " ")),
    ),
  };
}

function draw(wrap: HTMLElement, view: EditorView, source: string) {
  const data = parseTable(source);
  const state: Mounted = { source, data, at: mounted.get(wrap)?.at ?? [0, 0] };
  mounted.set(wrap, state);
  wrap.textContent = "";

  const grid = document.createElement("div");
  grid.className = "cm-lp-table-grid";
  const table = document.createElement("table");
  data.rows.forEach((cells, r) => {
    const tr = document.createElement("tr");
    cells.forEach((text, c) => {
      const cell = document.createElement(r === 0 ? "th" : "td");
      cell.contentEditable = "true";
      cell.spellcheck = false;
      cell.dataset.r = String(r);
      cell.dataset.c = String(c);
      cell.setAttribute(
        "aria-label",
        r === 0 ? `Column ${c + 1} heading` : `Row ${r}, column ${c + 1}`,
      );
      const align = data.align[c];
      if (align) cell.style.textAlign = align;
      paint(cell, text);
      tr.append(cell);
    });
    table.append(tr);
  });

  const button = (cls: string, label: string, svg: string, run: () => void) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `cm-lp-table-btn ${cls}`.trim();
    b.title = label;
    b.setAttribute("aria-label", label);
    b.innerHTML = icon(svg);
    // Keep the caret where it is, so the action knows its row and column.
    b.addEventListener("mousedown", (e) => e.preventDefault());
    b.addEventListener("click", run);
    return b;
  };

  const tools = document.createElement("div");
  tools.className = "cm-lp-table-tools";
  tools.append(
    button("", "Delete row", ICONS.row, () => {
      const [r, c] = current(wrap).at;
      if (r === 0) return;
      const next = removeRow(readCells(wrap, current(wrap).data), r);
      commit(wrap, view, next, [Math.min(r, next.rows.length - 1), c]);
    }),
    button("", "Delete column", ICONS.column, () => {
      const [r, c] = current(wrap).at;
      const next = removeColumn(readCells(wrap, current(wrap).data), c);
      commit(wrap, view, next, [r, Math.min(c, next.align.length - 1)]);
    }),
    button("", "Delete table", ICONS.trash, () => removeTable(wrap, view)),
  );

  // Under the table: a strip that adds a row, and the delete actions while a cell has the caret.
  const foot = document.createElement("div");
  foot.className = "cm-lp-table-foot";
  foot.append(
    button("cm-lp-table-add", "Add row", ICONS.plus, () => {
      const next = addRow(readCells(wrap, current(wrap).data));
      commit(wrap, view, next, [next.rows.length - 1, 0]);
    }),
    tools,
  );
  grid.append(
    table,
    button("cm-lp-table-add cm-lp-table-add-col", "Add column", ICONS.plus, () => {
      const next = addColumn(readCells(wrap, current(wrap).data));
      commit(wrap, view, next, [0, next.align.length - 1], "all");
    }),
    foot,
  );
  wrap.append(grid);
}

function current(wrap: HTMLElement): Mounted {
  const state = mounted.get(wrap);
  if (!state) throw new Error("Table widget is not mounted");
  return state;
}

/** Brings the grid in line with new Markdown, keeping the caret when the shape is the same. */
function sync(wrap: HTMLElement, view: EditorView, source: string) {
  const state = mounted.get(wrap);
  if (!state) return draw(wrap, view, source);
  if (state.source === source) return;
  const data = parseTable(source);
  const sameShape =
    data.rows.length === state.data.rows.length &&
    data.align.length === state.data.align.length &&
    data.align.every((a, i) => a === state.data.align[i]);
  if (!sameShape) return draw(wrap, view, source);
  state.source = source;
  state.data = data;
  data.rows.forEach((cells, r) => {
    cells.forEach((text, c) => {
      const cell = cellAt(wrap, r, c);
      if (!cell || (cell.textContent ?? "") === text) return;
      const focused = document.activeElement === cell;
      // A cell being typed in holds what was typed; only its outer spaces differ.
      if (focused && (cell.textContent ?? "").trim() === text) return;
      paint(cell, text);
      if (focused) caretTo(cell, "end");
    });
  });
}

function widgetAt(view: EditorView, pos: number): HTMLElement | null {
  for (const el of view.contentDOM.querySelectorAll<HTMLElement>(".cm-lp-table")) {
    if (view.posAtDOM(el) === pos) return el;
  }
  return null;
}

/** How a change to the table sits in the undo history. */
interface Step {
  userEvent: string;
  /** Kept apart from the steps on both sides of it, or only from the one before. */
  isolate?: "full" | "before";
}

/** A row or column added or removed is an undo step of its own. */
const STRUCTURE: Step = { userEvent: "input", isolate: "full" };

/** The cell typed in last: typing that goes on in it is one undo step, as it is in the text. */
let typedIn: WeakRef<HTMLElement> | null = null;

function typing(cell: HTMLElement | null, inputType: string | undefined): Step {
  const goesOn = cell !== null && typedIn?.deref() === cell;
  typedIn = cell ? new WeakRef(cell) : null;
  return {
    userEvent: inputType?.startsWith("delete") ? "delete" : "input.type",
    isolate: goesOn ? undefined : "before",
  };
}

/** Writes the table back as Markdown, and returns where the table starts. */
function write(wrap: HTMLElement, view: EditorView, data: TableData, step = STRUCTURE): number {
  const state = current(wrap);
  const from = view.posAtDOM(wrap);
  const next = serializeTable(data);
  if (next !== state.source) {
    view.dispatch({
      changes: { from, to: from + state.source.length, insert: next },
      userEvent: step.userEvent,
      annotations: step.isolate ? isolateHistory.of(step.isolate) : undefined,
    });
  }
  return from;
}

/** Writes a table whose rows or columns changed, then puts the caret in the given cell. */
function commit(
  wrap: HTMLElement,
  view: EditorView,
  data: TableData,
  focus: [row: number, column: number],
  select: "start" | "end" | "all" = "end",
) {
  const from = write(wrap, view, data);
  const cell = cellAt(widgetAt(view, from) ?? wrap, focus[0], focus[1]);
  if (cell) caretTo(cell, select);
}

/**
 * Takes the whole table out, as one undo step. The caret is put on the table
 * first, so that undoing brings the table back with the caret in it.
 */
function removeTable(wrap: HTMLElement, view: EditorView) {
  const from = view.posAtDOM(wrap);
  const to = from + current(wrap).source.length;
  view.dispatch({ selection: { anchor: from } });
  view.dispatch({
    changes: { from, to },
    userEvent: "delete",
    annotations: isolateHistory.of("full"),
  });
  view.focus();
}

/**
 * Leaves the table for the line above or below it, adding the line when the
 * table starts or ends the document.
 */
function leave(wrap: HTMLElement, view: EditorView, side: "before" | "after") {
  const from = view.posAtDOM(wrap);
  const end = from + current(wrap).source.length;
  const edge = side === "before" ? from === 0 : end === view.state.doc.length;
  const anchor = side === "before" ? Math.max(0, from - 1) : end + 1;
  view.dispatch({
    changes: edge ? { from: side === "before" ? 0 : end, insert: "\n" } : undefined,
    selection: { anchor },
    scrollIntoView: true,
    userEvent: edge ? "input" : "select",
  });
  view.focus();
}

function onKey(e: KeyboardEvent, wrap: HTMLElement, view: EditorView) {
  const cell = (e.target as HTMLElement).closest<HTMLElement>("[data-r]");
  if (!cell || e.isComposing) return;
  const state = current(wrap);
  const r = Number(cell.dataset.r);
  const c = Number(cell.dataset.c);
  const rows = state.data.rows.length;
  const columns = state.data.align.length;
  const mod = e.ctrlKey || e.metaKey;
  const go = (row: number, column: number, where: "start" | "end" | "all" = "all") => {
    const target = cellAt(wrap, row, column);
    if (target) caretTo(target, where);
  };
  const handled = () => {
    e.preventDefault();
    e.stopPropagation();
  };

  if (mod && (e.key.toLowerCase() === "z" || e.key.toLowerCase() === "y")) {
    handled();
    if (e.key.toLowerCase() === "y" || e.shiftKey) redo(view);
    else undo(view);
    // Undoing the table itself leaves no cell to be in: the caret goes back to the text.
    // A row or column that came back or went redrew the grid: the caret stays where it was.
    if (!wrap.isConnected) view.focus();
    else if (!wrap.contains(document.activeElement)) {
      const { data } = current(wrap);
      go(Math.min(r, data.rows.length - 1), Math.min(c, data.align.length - 1), "end");
    }
  } else if (e.key === "Escape" || (mod && e.key === "Enter")) {
    handled();
    leave(wrap, view, "after");
  } else if (e.key === "Tab") {
    handled();
    const index = r * columns + c + (e.shiftKey ? -1 : 1);
    if (index < 0) leave(wrap, view, "before");
    else if (index >= rows * columns) {
      commit(wrap, view, addRow(readCells(wrap, state.data)), [rows, 0]);
    } else go(Math.floor(index / columns), index % columns);
  } else if (e.key === "Enter") {
    handled();
    if (r + 1 < rows) go(r + 1, c);
    else commit(wrap, view, addRow(readCells(wrap, state.data)), [rows, c]);
  } else if (e.key === "ArrowDown" && !e.shiftKey) {
    handled();
    if (r + 1 < rows) go(r + 1, c, "end");
    else leave(wrap, view, "after");
  } else if (e.key === "ArrowUp" && !e.shiftKey) {
    handled();
    if (r > 0) go(r - 1, c, "end");
    else leave(wrap, view, "before");
  } else if (e.key === "ArrowLeft" && !e.shiftKey && !mod && caretEdges(cell).start) {
    handled();
    const index = r * columns + c - 1;
    if (index < 0) leave(wrap, view, "before");
    else go(Math.floor(index / columns), index % columns, "end");
  } else if (e.key === "ArrowRight" && !e.shiftKey && !mod && caretEdges(cell).end) {
    handled();
    const index = r * columns + c + 1;
    if (index >= rows * columns) leave(wrap, view, "after");
    else go(Math.floor(index / columns), index % columns, "start");
  } else if ((e.key === "Backspace" || e.key === "Delete") && !cell.textContent) {
    // In an empty cell there is nothing to delete but the row, when all of it is
    // empty, or the table, when all of that is. The header row never goes alone.
    const live = readCells(wrap, state.data);
    const blank = (cells: string[] | undefined) => !!cells?.every((text) => !text.trim());
    if (live.rows.every(blank)) {
      handled();
      removeTable(wrap, view);
    } else if (r > 0 && blank(live.rows[r])) {
      handled();
      const next = removeRow(live, r);
      // Backspace goes back to the row above; Delete stays, on the row that moved up.
      if (e.key === "Backspace") commit(wrap, view, next, [r - 1, c], "end");
      else commit(wrap, view, next, [Math.min(r, next.rows.length - 1), c], "start");
    }
  }
}

export class TableWidget extends WidgetType {
  constructor(readonly source: string) {
    super();
  }
  eq(other: TableWidget) {
    return other.source === this.source;
  }
  toDOM(view: EditorView) {
    const wrap = document.createElement("div");
    wrap.className = "cm-lp-table";
    draw(wrap, view, this.source);
    wrap.addEventListener("keydown", (e) => onKey(e, wrap, view));
    wrap.addEventListener("input", (e) => {
      const { inputType, isComposing } = e as InputEvent;
      const cell = (e.target as HTMLElement).closest<HTMLElement>("[data-r]");
      const { data } = current(wrap);
      write(wrap, view, readCells(wrap, data), typing(cell, inputType));
      // Typed Markdown takes its look at once; not mid-composition, which owns the DOM.
      if (!cell || isComposing) return;
      const selection = selectionIn(cell);
      paint(cell, cell.textContent ?? "");
      if (selection) select(cell, selection);
    });
    wrap.addEventListener("focusin", (e) => {
      const cell = (e.target as HTMLElement).closest<HTMLElement>("[data-r]");
      if (cell) current(wrap).at = [Number(cell.dataset.r), Number(cell.dataset.c)];
    });
    // Cells hold plain text: pasted formatting and line breaks are dropped.
    wrap.addEventListener("paste", (e) => {
      if (!(e.target as HTMLElement).closest("[data-r]")) return;
      e.preventDefault();
      const text = (e.clipboardData?.getData("text/plain") ?? "").replace(/\s*\n\s*/g, " ");
      document.execCommand("insertText", false, text);
    });
    wrap.addEventListener("drop", (e) => e.preventDefault());
    return wrap;
  }
  updateDOM(dom: HTMLElement, view: EditorView) {
    sync(dom, view, this.source);
    return true;
  }
  get estimatedHeight() {
    return 44 * this.source.split("\n").length;
  }
  ignoreEvent() {
    return true;
  }
}

/**
 * Puts the caret in a cell of the table that starts at `pos`: its first cell,
 * the first cell of its last row, its very last cell, or the one at a row and column.
 */
export function focusTable(
  view: EditorView,
  pos: number,
  cell: "first" | "last-row" | "last" | [row: number, column: number] = "first",
  select: "start" | "end" | "all" = "all",
): boolean {
  const wrap = widgetAt(view, pos);
  const state = wrap ? mounted.get(wrap) : null;
  if (!wrap || !state) return false;
  const [row, column] =
    typeof cell !== "string"
      ? cell
      : [
          cell === "first" ? 0 : state.data.rows.length - 1,
          cell === "last" ? state.data.align.length - 1 : 0,
        ];
  const target = cellAt(wrap, row, column);
  if (!target) return false;
  caretTo(target, select);
  return true;
}
