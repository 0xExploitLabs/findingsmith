import { isDeepStrictEqual } from "node:util";
import { type Finding, PROPERTIES, type Project } from "../src/domain/types";
import { joinParts, type Part, splitParts } from "../src/markdown/sections";
import { hasContent } from "../src/markdown/text";

/*
 * An edit of a record that somebody else has written since it was read. Three
 * copies tell what each side did: `base`, which the edit started from, `mine`,
 * the tester's edit of it, and `theirs`, which is stored now. What only one
 * side changed is taken from that side, and what both changed is the tester's.
 */

const keyOf = (part: Part) => part.title.toLowerCase();
export const textOf = (part: Part) => part.lines.join("\n").trim();

/** Whether two parts say the same. One that is only a blank line or a list marker says nothing. */
function same(a: Part | undefined, b: Part | undefined): boolean {
  if (!a || !b) return a === b;
  const [x, y] = [textOf(a), textOf(b)];
  return x === y || !(hasContent(x) || hasContent(y));
}

/**
 * Names each part so that the same one has the same name in all three copies:
 * by its heading, and where a heading is repeated, by the text under it first.
 */
function named(parts: Part[], base: Part[]): Map<string, Part> {
  const names = new Map<Part, string>();
  const free = new Set(base.keys());
  for (const isSame of [same, () => true]) {
    for (const part of parts) {
      if (names.has(part)) continue;
      const at = [...free].find((i) => {
        const before = base[i];
        return before && keyOf(before) === keyOf(part) && isSame(before, part);
      });
      if (at === undefined) continue;
      free.delete(at);
      names.set(part, String(at));
    }
  }
  const added = new Map<string, number>();
  return new Map(
    parts.map((part) => {
      const known = names.get(part);
      if (known) return [known, part];
      const key = keyOf(part);
      const nth = (added.get(key) ?? 0) + 1;
      added.set(key, nth);
      return [`${key}\n${nth}`, part];
    }),
  );
}

/** One part as both sides leave it; undefined when it is to go. Text is kept rather than dropped. */
function mergePart(base?: Part, mine?: Part, theirs?: Part): Part | undefined {
  // First, so that my own spaces and blank lines stay as they are typed.
  if (same(theirs, base) || same(theirs, mine)) return mine;
  if (same(mine, base)) {
    // The heading may still have been written otherwise by me.
    return theirs && mine && mine.head !== base?.head ? { ...theirs, head: mine.head } : theirs;
  }
  if (!mine) return theirs;
  // Both added the heading, and I have written nothing under mine.
  return !base && !hasContent(textOf(mine)) ? theirs : mine;
}

/**
 * Merges two documents by their `##` sections. The order is that of the side
 * that changed it, mine when both did. A heading that was renamed is one that
 * was removed and one that was added: text written under its old name meanwhile
 * comes back under that name, beside the renamed one.
 */
export function mergeBody(base: string, mine: string, theirs: string): string {
  if (theirs === base || theirs === mine) return mine;
  if (mine === base) return theirs;
  const before = splitParts(base);
  const b = named(before, before);
  const m = named(splitParts(mine), before);
  const t = named(splitParts(theirs), before);
  const merged = new Map<string, Part>();
  for (const name of new Set([...m.keys(), ...t.keys()])) {
    const part = mergePart(b.get(name), m.get(name), t.get(name));
    if (part) merged.set(name, part);
  }
  const moved = [...m.keys()].join() !== [...b.keys()].join();
  const [first, second] = moved ? [m, t] : [t, m];
  const order = [...first.keys()].filter((name) => merged.has(name));
  // What only the other side has goes after what it follows there.
  let after = -1;
  for (const name of second.keys()) {
    if (!merged.has(name)) continue;
    const at = order.indexOf(name);
    if (at >= 0) after = at;
    else order.splice(++after, 0, name);
  }
  return joinParts(order.flatMap((name) => merged.get(name) ?? []));
}

/** The fields that rate a finding: each means something only beside the others. */
const RATING = ["cvss", "manualSeverity", "override"] as const satisfies (keyof Finding)[];

/** The later of two ISO dates. */
export const later = (a: string, b: string): string => (a.localeCompare(b) > 0 ? a : b);

/** Copies the fields that I changed over what is stored. `together` are changed as one. */
function mergeFields<T extends Project | Finding>(
  base: T,
  mine: T,
  theirs: T,
  together: readonly (keyof T)[] = [],
): T {
  const isMine = (key: keyof T) => !isDeepStrictEqual(mine[key], base[key]);
  const all = together.some(isMine);
  const merged = { ...theirs };
  for (const key of Object.keys(mine) as (keyof T)[]) {
    if (together.includes(key) ? all : isMine(key)) merged[key] = mine[key];
  }
  return {
    ...merged,
    body: mergeBody(base.body, mine.body, theirs.body),
    updatedAt: later(mine.updatedAt, theirs.updatedAt),
  };
}

export const mergeProject = (base: Project, mine: Project, theirs: Project): Project =>
  mergeFields(base, mine, theirs);

export function mergeFinding(base: Finding, mine: Finding, theirs: Finding): Finding {
  const properties = PROPERTIES.filter((key) => {
    const [b, m, t] = [base, mine, theirs].map((f) => f.properties.includes(key));
    return m === b ? t : m;
  });
  return { ...mergeFields(base, mine, theirs, RATING), properties };
}
