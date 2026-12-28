export interface TextChange {
  from: number;
  to: number;
  insert: string;
}

/** Above this many added and removed lines, comparing gets slow and the result means little. */
const MAX_CHANGED_LINES = 1000;

/** The smallest single replacement that turns `before` into `after`, or null if they are equal. */
export function minimalChange(before: string, after: string): TextChange | null {
  if (before === after) return null;
  const shorter = Math.min(before.length, after.length);
  let start = 0;
  while (start < shorter && before.charCodeAt(start) === after.charCodeAt(start)) start++;
  let end = 0;
  while (
    end < shorter - start &&
    before.charCodeAt(before.length - 1 - end) === after.charCodeAt(after.length - 1 - end)
  ) {
    end++;
  }
  return { from: start, to: before.length - end, insert: after.slice(start, after.length - end) };
}

/**
 * The changes that turn `before` into `after`, one for each block of changed lines. Unchanged lines
 * in between stay untouched, so positions in them remain valid. Returns null if the texts differ too much.
 */
export function lineChanges(before: string, after: string): TextChange[] | null {
  const a = splitLines(before);
  const b = splitLines(after);
  const kept = commonLines(a, b);
  if (!kept) return null;

  const changes: TextChange[] = [];
  let [lineA, lineB, offset] = [0, 0, 0];
  for (const [nextA, nextB] of [...kept, [a.length, b.length] as const]) {
    const removed = a.slice(lineA, nextA).join("");
    const change = minimalChange(removed, b.slice(lineB, nextB).join(""));
    if (change) changes.push({ from: offset + change.from, to: offset + change.to, insert: change.insert });
    offset += removed.length + (a[nextA]?.length ?? 0);
    [lineA, lineB] = [nextA + 1, nextB + 1];
  }
  return changes;
}

/** Lines with their line break, so that joining them gives the text again. */
function splitLines(text: string): string[] {
  return text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
}

/** Pairs of indexes of the lines that both texts share, in order. Null if there are too many edits. */
function commonLines(a: string[], b: string[]): [number, number][] | null {
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let end = 0;
  while (end < Math.min(a.length, b.length) - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;

  const middle = myers(a.slice(start, a.length - end), b.slice(start, b.length - end));
  if (!middle) return null;
  const pairs: [number, number][] = [];
  for (let i = 0; i < start; i++) pairs.push([i, i]);
  for (const [x, y] of middle) pairs.push([start + x, start + y]);
  for (let i = end; i > 0; i--) pairs.push([a.length - i, b.length - i]);
  return pairs;
}

/** The greedy algorithm from Myers, "An O(ND) Difference Algorithm and Its Variations" (1986). */
function myers(a: string[], b: string[]): [number, number][] | null {
  const limit = Math.min(a.length + b.length, MAX_CHANGED_LINES);
  const zero = limit + 1;
  // reach[zero + k] is the furthest x on diagonal k = x - y with the current number of edits.
  const reach = new Int32Array(2 * limit + 3);
  const at = (k: number) => reach[zero + k] ?? 0;
  const goesDown = (k: number, edits: number) => k === -edits || (k !== edits && at(k - 1) < at(k + 1));
  const steps: Int32Array[] = [];

  let found = false;
  for (let edits = 0; edits <= limit && !found; edits++) {
    steps.push(reach.slice(zero - edits - 1, zero + edits + 2));
    for (let k = -edits; k <= edits && !found; k += 2) {
      let x = goesDown(k, edits) ? at(k + 1) : at(k - 1) + 1;
      while (x < a.length && x - k < b.length && a[x] === b[x - k]) x++;
      reach[zero + k] = x;
      found = x >= a.length && x - k >= b.length;
    }
  }
  if (!found) return null;

  // Walk back from the end. Diagonal moves are shared lines.
  const pairs: [number, number][] = [];
  let x = a.length;
  let k = a.length - b.length;
  for (let edits = steps.length - 1; edits >= 0; edits--) {
    reach.set(steps[edits] ?? [], zero - edits - 1);
    const down = goesDown(k, edits);
    const moved = down ? at(k + 1) : at(k - 1) + 1;
    while (x > moved) {
      x--;
      pairs.push([x, x - k]);
    }
    k += down ? 1 : -1;
    x = down ? moved : moved - 1;
  }
  return pairs.reverse();
}
