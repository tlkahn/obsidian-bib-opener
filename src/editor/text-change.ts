export interface TextChange {
  from: number;
  to: number;
  insert: string;
}

/** Above this many added and removed lines or words, comparing gets slow and the result means little. */
const MAX_EDITS = 1000;

const isHighSurrogate = (unit: number) => unit >= 0xd800 && unit <= 0xdbff;
const isLowSurrogate = (unit: number) => unit >= 0xdc00 && unit <= 0xdfff;

/** The smallest single replacement that turns `before` into `after`, or null if they are equal. */
export function minimalChange(before: string, after: string): TextChange | null {
  if (before === after) return null;
  const shorter = Math.min(before.length, after.length);
  let start = 0;
  while (start < shorter && before.charCodeAt(start) === after.charCodeAt(start)) start++;
  // Characters such as 𠀀 are two units long. A cursor must never end up between them.
  if (start > 0 && isHighSurrogate(before.charCodeAt(start - 1))) start--;
  let end = 0;
  while (
    end < shorter - start &&
    before.charCodeAt(before.length - 1 - end) === after.charCodeAt(after.length - 1 - end)
  ) {
    end++;
  }
  if (end > 0 && isLowSurrogate(before.charCodeAt(before.length - end))) end--;
  return { from: start, to: before.length - end, insert: after.slice(start, after.length - end) };
}

/** Lines from `startA` to `endA` that become the lines from `startB` to `endB`. */
interface Block {
  startA: number;
  endA: number;
  startB: number;
  endB: number;
}

/**
 * The changes that turn `before` into `after`, one for each block of changed lines, so that positions
 * between them stay valid. BibTeX repeats many lines, so this is a good guess about where something was
 * added or removed, and not a certainty. Returns null if the texts differ too much.
 */
export function lineChanges(before: string, after: string): TextChange[] | null {
  const a = splitLines(before);
  const b = splitLines(after);
  const kept = commonUnits(a, b);
  if (!kept) return null;

  const blocks: Block[] = [];
  let [startA, startB] = [0, 0];
  for (const [endA, endB] of [...kept, [a.length, b.length] as const]) {
    if (endA > startA || endB > startB) blocks.push({ startA, endA, startB, endB });
    [startA, startB] = [endA + 1, endB + 1];
  }
  blocks.forEach((block, i) => alignToEntry(a, b, block, blocks[i - 1], blocks[i + 1]));

  const changes: TextChange[] = [];
  let line = 0;
  let offset = 0;
  for (const block of blocks) {
    while (line < block.startA) offset += a[line++]?.length ?? 0;
    const removed = a.slice(block.startA, block.endA).join("");
    const added = b.slice(block.startB, block.endB).join("");
    for (const { from, to, insert } of wordChanges(removed, added)) {
      changes.push({ from: offset + from, to: offset + to, insert });
    }
  }
  return changes;
}

/** Changes within a block of changed lines, so that the cursor stays in its field. */
function wordChanges(before: string, after: string): TextChange[] {
  const words = (text: string) => text.match(/[\p{L}\p{N}]+|\s+|./gu) ?? [];
  const a = before && after ? words(before) : [before];
  const b = before && after ? words(after) : [after];
  const changes: TextChange[] = [];
  let [startA, startB, offset] = [0, 0, 0];
  for (const [endA, endB] of [...(commonUnits(a, b) ?? []), [a.length, b.length] as const]) {
    const removed = a.slice(startA, endA).join("");
    const change = minimalChange(removed, b.slice(startB, endB).join(""));
    if (change) changes.push({ from: offset + change.from, to: offset + change.to, insert: change.insert });
    offset += removed.length + (a[endA]?.length ?? 0);
    [startA, startB] = [endA + 1, endB + 1];
  }
  return changes;
}

/**
 * An added or removed block can often sit at several places, because entries end with the same lines.
 * Moves it to the place where it starts with an entry, if there is one.
 */
function alignToEntry(a: string[], b: string[], block: Block, previous?: Block, next?: Block): void {
  const added = block.startA === block.endA;
  if (!added && block.startB !== block.endB) return;
  const lines = added ? b : a;
  const start = added ? block.startB : block.startA;
  const end = added ? block.endB : block.endA;
  const first = (added ? previous?.endB : previous?.endA) ?? 0;
  const last = (added ? next?.startB : next?.startA) ?? lines.length;

  const startsEntry = (shift: number) => lines[start + shift]?.startsWith("@") === true;
  let shift = 0;
  while (!startsEntry(shift) && end + shift < last && lines[start + shift] === lines[end + shift]) shift++;
  if (!startsEntry(shift)) {
    shift = 0;
    while (!startsEntry(shift) && start + shift > first && lines[start + shift - 1] === lines[end + shift - 1]) shift--;
  }
  if (!startsEntry(shift)) return;
  block.startA += shift;
  block.endA += shift;
  block.startB += shift;
  block.endB += shift;
}

/** Lines with their line break, so that joining them gives the text again. */
function splitLines(text: string): string[] {
  return text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
}

/** Pairs of indexes of the lines or words that both lists share, in order. Null if there are too many edits. */
function commonUnits(a: string[], b: string[]): [number, number][] | null {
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
  const limit = Math.min(a.length + b.length, MAX_EDITS);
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
