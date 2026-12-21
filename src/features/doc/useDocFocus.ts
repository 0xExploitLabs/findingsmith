import type { RefObject } from "react";
import { fieldId, useFocusRequest } from "../../state/focus";
import { openRail } from "../../ui/Rail";
import type { DocController } from "../editor/DocEditor";

/**
 * Takes a check's focus request on a writing screen: a field on the page or
 * in its rail, a section, a line or the start of the write-up. A field in the
 * rail brings the rail out first.
 */
export function useDocFocus(doc: string, editor: RefObject<DocController | null>): void {
  useFocusRequest(doc, (target) => {
    if ("field" in target) {
      const focus = () => {
        const el = document.getElementById(fieldId(target.field));
        el?.scrollIntoView({ block: "nearest" });
        el?.focus();
        return !!el;
      };
      if (focus()) return;
      openRail();
      // The rail is drawn in the next frame, and a sheet takes focus in the one after.
      requestAnimationFrame(() => requestAnimationFrame(focus));
    } else if ("section" in target) editor.current?.revealSection(target.section);
    else if ("text" in target) editor.current?.revealText(target.text);
    else if ("start" in target) editor.current?.focusFirstSection();
  });
}
