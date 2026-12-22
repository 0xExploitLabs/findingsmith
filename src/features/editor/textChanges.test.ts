import { ChangeSet, Text } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { textChanges } from "./textChanges";

const apply = (was: string, now: string) => ChangeSet.of(textChanges(was, now), was.length);
const lines = (...all: string[]) => all.join("\n");

describe("the changes that turn one text into another", () => {
  const was = lines("## A", "", "", "## B", "", "typed here", "", "## C", "", "");

  it.each([
    ["nothing", was, was],
    ["an empty text", "", was],
    ["everything", was, ""],
    ["other text", was, "x\ny"],
    ["repeated lines", lines("a", "a", "b", "a"), lines("a", "b", "a", "a", "a")],
    ["a line break at the end", "a\nb", "a\nb\n"],
    ["a line break at the start", "a\nb", "\na\nb"],
    ["one side much longer", "x", Array.from({ length: 5000 }, (_, i) => `line ${i}`).join("\n")],
  ])("give the new text exactly: %s", (_, a, b) => {
    expect(
      apply(a, b)
        .apply(Text.of(a.split("\n")))
        .toString(),
    ).toBe(b);
    expect(
      apply(b, a)
        .apply(Text.of(b.split("\n")))
        .toString(),
    ).toBe(a);
  });

  it("leave a line alone that stays while text comes in above and below it", () => {
    const now = lines(
      "## A",
      "",
      "Above.",
      "",
      "## B",
      "",
      "typed here",
      "",
      "## C",
      "",
      "Below.",
      "",
    );
    const changes = apply(was, now);
    expect(changes.apply(Text.of(was.split("\n"))).toString()).toBe(now);
    const from = was.indexOf("typed");
    expect(changes.touchesRange(from, from + "typed here".length)).toBe(false);
    expect(changes.mapPos(from + 3)).toBe(now.indexOf("typed") + 3);
  });

  it("are only the words that differ inside a line", () => {
    const changes = apply("one two three", "one 2 three");
    expect(changes.touchesRange(0, 3)).toBe(false);
    expect(changes.touchesRange(8, 13)).toBe(false);
  });

  it("are found quickly in two long texts that differ throughout", () => {
    const long = (word: string) =>
      Array.from({ length: 20_000 }, (_, i) => `${word} ${i}`).join("\n");
    const start = performance.now();
    textChanges(long("a"), long("b"));
    expect(performance.now() - start).toBeLessThan(500);
  });
});
