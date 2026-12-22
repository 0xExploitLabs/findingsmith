import { describe, expect, it } from "vitest";
import { createFinding } from "./factories";
import { putBack } from "./putBack";
import type { Finding } from "./types";

function finding(title: string, order: number, number: number): Finding {
  return { ...createFinding("p"), title, order, number };
}

/** The list as storage reads it: by place, and by nothing else. */
const read = (fs: Finding[]) => [...fs].sort((a, b) => a.order - b.order).map((f) => f.title);
const ids = (fs: Finding[]) => Object.fromEntries(fs.map((f) => [f.title, f.number]));

describe("deleted findings put back", () => {
  const a = finding("A", 0, 1);
  const b = finding("B", 1, 2);
  const c = finding("C", 2, 3);
  const d = finding("D", 3, 4);

  it("return to their places under their numbers, and the rest are left as they were", () => {
    const list = putBack([a, d], [b, c]);
    expect(list.map((f) => f.title)).toEqual(["A", "B", "C", "D"]);
    expect(ids(list)).toEqual({ A: 1, B: 2, C: 3, D: 4 });
    expect(list.every((f, i) => f === [a, b, c, d][i])).toBe(true);
  });

  it("take back their position in a list reordered meanwhile, and no two findings share a place", () => {
    // B was deleted, then D was moved to the top: D 0, A 1, C 2. B's place, 1, is A's now.
    const list = putBack([{ ...d, order: 0 }, { ...a, order: 1 }, c], [b]);
    expect(list.map((f) => f.title)).toEqual(["D", "B", "A", "C"]);
    expect(list.map((f) => f.order)).toEqual([0, 1, 2, 3]);
    expect(read(list)).toEqual(["D", "B", "A", "C"]);
  });

  it("take the next free number when a renumbering gave theirs away", () => {
    // B was deleted, then the rest were renumbered 1 to 3.
    const list = putBack([a, { ...c, number: 2 }, { ...d, number: 3 }], [b]);
    expect(ids(list)).toEqual({ A: 1, B: 4, C: 2, D: 3 });
  });
});
