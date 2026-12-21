import { syntaxTree } from "@codemirror/language";
import type { EditorState, Line, Text } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { SyntaxNode } from "@lezer/common";

/* What the rules for the keys at a block's edge read from the editor. */

export type Command = (view: EditorView) => boolean;

export interface Span {
  from: number;
  to: number;
}

/** The node of the given name around `pos`, looked for on both sides of it. */
export function nodeAround(state: EditorState, pos: number, name: string): SyntaxNode | null {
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
export function caret(state: EditorState): number | null {
  const { main, ranges } = state.selection;
  return ranges.length === 1 && main.empty ? main.head : null;
}

/**
 * The line the caret is at the edge of, and the line beyond that edge: at the
 * start of a line with the line above it, where Backspace acts, or at the end
 * of a line with the line below it, where Delete does. Null anywhere else.
 */
export function lineEdge(
  state: EditorState,
  forward: boolean,
): { line: Line; beside: Line } | null {
  const head = caret(state);
  if (head === null) return null;
  const line = state.doc.lineAt(head);
  if (head !== (forward ? line.to : line.from)) return null;
  const number = line.number + (forward ? 1 : -1);
  if (number < 1 || number > state.doc.lines) return null;
  return { line, beside: state.doc.line(number) };
}

/**
 * The lines of a table that is drawn as a grid and edited in place. Null for
 * a table nested in a list or a quote, which stays Markdown.
 */
export function gridSpan(doc: Text, table: Span): Span | null {
  const from = doc.lineAt(table.from).from;
  return from === table.from ? { from, to: doc.lineAt(table.to).to } : null;
}
