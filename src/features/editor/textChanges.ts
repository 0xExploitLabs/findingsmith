interface Change {
  from: number;
  to: number;
  insert: string;
}

/** The most pairs of lines that are compared. Texts further apart are replaced in one stretch. */
const COMPARED = 4_000_000;

/** The one stretch where two texts differ, `offset` into the document. */
function stretch(was: string, now: string, offset: number): Change[] {
  if (was === now) return [];
  const shorter = Math.min(was.length, now.length);
  let start = 0;
  while (start < shorter && was[start] === now[start]) start++;
  let end = 0;
  while (end < shorter - start && was.at(-1 - end) === now.at(-1 - end)) end++;
  return [
    {
      from: offset + start,
      to: offset + was.length - end,
      insert: now.slice(start, now.length - end),
    },
  ];
}

/** The lines two texts have in common, in order: a longest common subsequence, as pairs of line numbers. */
function commonLines(a: string[], b: string[]): [number, number][] {
  const width = b.length + 1;
  const longest = new Uint32Array((a.length + 1) * width);
  const at = (i: number, j: number) => longest[i * width + j] ?? 0;
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      longest[i * width + j] =
        a[i] === b[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
    }
  }
  const pairs: [number, number][] = [];
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i] === b[j]) pairs.push([i++, j++]);
    else if (at(i + 1, j) >= at(i, j + 1)) i++;
    else j++;
  }
  return pairs;
}

/**
 * What to change in one text to make it another, a change for each place where
 * they differ. All that is the same is left alone, and with it the cursor, the
 * selection and the Undo history that are there.
 */
export function textChanges(was: string, now: string): Change[] {
  const [whole] = stretch(was, now, 0);
  if (!whole) return [];
  // Only the lines of that stretch, whole ones.
  const from = was.slice(0, whole.from).lastIndexOf("\n") + 1;
  const tail = was.indexOf("\n", whole.to);
  const kept = tail < 0 ? 0 : was.length - tail;
  const before = was.slice(from, was.length - kept);
  const after = now.slice(from, now.length - kept);
  const a = before.split("\n");
  const b = after.split("\n");
  if (a.length * b.length > COMPARED) return [whole];

  const common = commonLines(a, b);
  if (common.length === 0) return [whole];
  const changes: Change[] = [];
  let [line, other, offset] = [0, 0, from];
  for (const [i, j] of [...common, [a.length, b.length] as const]) {
    // Each line with the break after it, and those at the end with the one before them.
    const isEnd = i === a.length;
    const text = (lines: string[]) => lines.map((l) => (isEnd ? `\n${l}` : `${l}\n`)).join("");
    const gone = text(a.slice(line, i));
    changes.push(...stretch(gone, text(b.slice(other, j)), isEnd ? offset - 1 : offset));
    offset += gone.length + (a[i]?.length ?? 0) + 1;
    line = i + 1;
    other = j + 1;
  }
  return changes;
}
