import { nextNumber } from "./numbering";
import type { Finding } from "./types";

/**
 * A project's findings with deleted ones put back, in manual order. Each
 * returns to the position it had: where the list was reordered meanwhile, it
 * stands before the finding that took its place. Every finding then holds a
 * place of its own, so storage reads the list in the same order. Each keeps
 * its number too, unless a renumbering gave it to another finding: then it
 * takes the next free one. Findings that do not change are returned as they
 * were.
 */
export function putBack(findings: Finding[], back: Finding[]): Finding[] {
  const taken = new Set(findings.map((f) => f.number));
  let free = nextNumber([...findings, ...back]);
  const returning = back.map((f) => (taken.has(f.number) ? { ...f, number: free++ } : f));
  // The sort is stable: of two findings on one place, the returning one comes first.
  return [...returning, ...findings]
    .sort((a, b) => a.order - b.order)
    .map((f, order) => (f.order === order ? f : { ...f, order }));
}
