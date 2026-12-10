import { describe, expect, it } from "vitest";
import {
  CODE_BG,
  contrast,
  coverPixels,
  FAINT,
  INK,
  MUTED,
  onColor,
  PAPER,
  STRIPE,
  SYNTAX,
  textAccent,
  WASH,
} from "./palette";

describe("the report's colours", () => {
  it("sets white on a dark accent and ink on a light one", () => {
    expect(onColor("#036877")).toBe(PAPER);
    expect(onColor("#24292F")).toBe(PAPER);
    expect(onColor("#FFD84D")).toBe(INK);
    expect(onColor("#FFFFFF")).toBe(INK);
  });

  it("breaks the cover's edge into the same pixels every time, thinning downwards", () => {
    const rows = coverPixels(34, 4);
    expect(rows).toEqual(coverPixels(34, 4));
    const inked = rows.map((row) => row.filter(Boolean).length);
    expect(inked[0]).toBeGreaterThan(inked[1] ?? 0);
    expect(inked[1]).toBeGreaterThan(inked[3] ?? 0);
    expect(inked[0]).toBeLessThan(34);
  });

  it("sets every text colour at 4.5:1 or more on what it is printed on", () => {
    const on = (texts: string[], fills: string[]) => {
      for (const text of texts) {
        for (const fill of fills) {
          expect(contrast(text, fill), `${text} on ${fill}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    };
    on([INK, MUTED, FAINT], [PAPER, STRIPE, WASH]);
    on([INK, MUTED, ...Object.values(SYNTAX)], [CODE_BG]);
  });

  it("keeps an accent that reads as text, and darkens a pale one only as far as it must", () => {
    expect(textAccent("#036877")).toBe("#036877");
    for (const pale of ["#FFD84D", "#29A3FF", "#FFFFFF", "#B3541E"]) {
      const text = textAccent(pale);
      expect(contrast(text, CODE_BG)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(text, CODE_BG)).toBeLessThan(5.5);
    }
  });
});
