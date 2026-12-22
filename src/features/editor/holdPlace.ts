import type { TransactionSpec } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { scrollParent } from "../../ui/scroll";

/**
 * Dispatches a change that did not come from the person at this editor, and
 * leaves what they look at where it is on the screen: the line of their cursor
 * when it is in view, or else the first line that is.
 */
export function dispatchInPlace(view: EditorView, spec: TransactionSpec): void {
  const scroller = scrollParent(view.dom);
  const { top, bottom } = scroller.getBoundingClientRect();
  const topOf = (pos: number) => view.coordsAtPos(pos, 1)?.top;

  let pos = view.state.selection.main.head;
  let before = topOf(pos);
  if (before === undefined || before < top || before > bottom) {
    pos = view.lineBlockAtHeight(top - view.documentTop).to;
    before = topOf(pos);
  }
  const tr = view.state.update(spec);
  view.dispatch(tr);
  if (before === undefined) return;
  // As the cursor is moved: text that comes in right at it goes after it.
  const after = topOf(tr.changes.mapPos(pos, -1));
  if (after !== undefined) scroller.scrollTop += after - before;
}
