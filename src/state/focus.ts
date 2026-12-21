import { useEffect } from "react";
import { useEvent } from "../ui/useEvent";

/** The fields a link can focus: the report's particulars, and a finding's. */
export type FieldName =
  | "client"
  | "preparedBy"
  | "reportDate"
  | "startDate"
  | "title"
  | "assets"
  | "cvss"
  | "status"
  | "override-reason";

/** Where a link asks the screen it opens to put the cursor or the view. */
export type FocusTarget =
  /** The field with the id `field-<name>`, in the page or its rail. */
  | { field: FieldName }
  /** Where the text of the `## section` of the document on screen goes. */
  | { section: string }
  /** The first place the document on screen holds this text. */
  | { text: string }
  /** Where the document's first section's text goes. */
  | { start: true }
  /** In the preview, the page an anchor of the report lands on: "f-<finding id>". */
  | { anchor: string };

let pending: { doc: string; target: FocusTarget } | null = null;
const listeners = new Set<() => void>();

/**
 * Asks the screen that shows `doc` (a finding's id, `details:<project id>`,
 * `report:<project id>`) to focus `target`. Made just before the link
 * navigates, and taken when that screen is drawn; a screen already showing
 * `doc` takes it at once.
 */
export function requestFocus(doc: string, target: FocusTarget): void {
  pending = { doc, target };
  for (const listener of listeners) listener();
}

/**
 * Takes a focus request for `doc` when it opens and while it is open. The
 * target is applied two frames later, once the editor and the rail are laid out.
 */
export function useFocusRequest(doc: string, apply: (target: FocusTarget) => void): void {
  const run = useEvent(apply);
  useEffect(() => {
    let frame = 0;
    const take = () => {
      const request = pending;
      if (request?.doc !== doc) return;
      cancelAnimationFrame(frame);
      // Taken only when applied: a screen drawn twice on opening asks twice.
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          if (pending !== request) return;
          pending = null;
          run(request.target);
        });
      });
    };
    take();
    listeners.add(take);
    return () => {
      listeners.delete(take);
      cancelAnimationFrame(frame);
    };
  }, [doc, run]);
}

/** The id that a field a focus request can name carries. */
export const fieldId = (name: FieldName) => `field-${name}`;
