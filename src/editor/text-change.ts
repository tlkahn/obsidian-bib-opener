import { ChangeSet } from "@codemirror/state";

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
 * added or removed, and not a certainty. If the texts differ too much, only their common start and end stay.
 */
export function lineChanges(before: string, after: string): TextChange[] {
  const a = splitLines(before);
  const b = splitLines(after);
  const kept = commonUnits(a, b);
  if (!kept) return singleChange(before, after);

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
    const inBlock = fieldChanges(a.slice(block.startA, block.endA), b.slice(block.startB, block.endB));
    changes.push(...inBlock.map((change) => shifted(change, offset)));
  }
  return changes;
}

function singleChange(before: string, after: string): TextChange[] {
  const change = minimalChange(before, after);
  return change ? [change] : [];
}

const shifted = ({ from, to, insert }: TextChange, by: number): TextChange => ({ from: from + by, to: to + by, insert });

interface Range {
  from: number;
  to: number;
}

interface Part extends Range {
  name: string;
}

/** A comment, named by its text, and by its field if it is in the same line. It starts with its indentation if it has a line of its own. */
interface Comment extends Part {
  indentation: number;
}

interface Field extends Part {
  /** The position behind the equals sign. */
  start?: number;
  /** Where the last part of the value ends. A comma and comments can follow. */
  end?: number;
  /** Where the text between the first and the last brace or quote is. */
  value?: { from: number; to?: number };
  /** Whether the value has several parts, as in: jan # "--" # feb */
  isJoined?: boolean;
}

interface Entry extends Part {
  key: string;
  /** The start of the entry has no name. The text behind its closing bracket is called "}". */
  fields: Field[];
  /** Comments between and behind the fields. */
  comments: Comment[];
}

/**
 * The start of an entry with its key, a comment, a word that can be the name of a field, or a character that
 * opens or closes. Comments are possible before the bracket
 * and before the key too.
 */
const TOKEN =
  /(@([\p{L}\p{M}\p{N}_-]+)(?:\s|%[^\n]*\n)*)([{(])(?:\s|%[^\n]*\n)*((?!["%])[^\s,{}]*)|([^\s"#%'(),={}@]+)|[{}()"#%]/gu;

const EQUALS = /(?:\s|%[^\n]*\n)*=/y;

/** The entries of a text, named by type and key, with their fields. The text above them is an entry without a name. */
function readEntries(text: string): Entry[] {
  const entries: Entry[] = [];
  const endLast = (parts: Part[], to: number) => {
    const last = parts[parts.length - 1];
    if (last) last.to = to;
  };
  let field: Field = { name: "", from: 0, to: text.length };
  const startEntry = (type: string, key: string, from: number) => {
    endLast(entries, from);
    field.to = from;
    field = { name: "", from, to: text.length };
    entries.push({ name: `${type}{${key}`, key, from, to: text.length, fields: [field], comments: [] });
  };
  const startField = (name: string, from: number, endOfLast = from) => {
    field.to = endOfLast;
    field = { name, from, to: text.length };
    entries[entries.length - 1]?.fields.push(field);
  };

  startEntry("", "", 0);
  let close = ""; // The bracket that closes the current entry
  let isComment = false;
  let depth = 0;
  let isQuoted = false;
  const tokens = new RegExp(TOKEN);
  for (let match = tokens.exec(text); match; match = tokens.exec(text)) {
    const [found, beforeBracket = "", type, open, keyWord = "", name] = match;
    const { index } = match;
    if (type) {
      const lineStart = startOfLine(text, index);
      const closing = open === "{" ? "}" : ")";
      const isCommentBlock = type.toLowerCase() === "comment";
      // In @string{name = "..."}, the name takes the place of the key. Real keys can contain "=".
      const [word = ""] = type.toLowerCase() === "string" ? keyWord.split("=") : [keyWord];
      const key = isCommentBlock ? "" : (word.split(closing)[0] ?? "");
      const keyEnd = index + found.length - keyWord.length + key.length;
      // Entries without a closing bracket end where the next one starts. "@smith (2020)" is a part of a value.
      const endsLast = !isComment && lineStart !== null && key !== "" && /^\s*[,=]/.test(text.slice(keyEnd, keyEnd + 100));
      if (close && !endsLast) {
        tokens.lastIndex = index + 1; // The bracket still counts.
        continue;
      }
      [isComment, close] = [isCommentBlock, closing];
      tokens.lastIndex = isComment ? index + beforeBracket.length + 1 : keyEnd;
      startEntry(type.toLowerCase(), key, lineStart ?? index);
      [depth, isQuoted] = [0, false];
    } else if (found === "%") {
      if (depth > 0 || isQuoted || isComment) continue;
      const lineEnd = text.indexOf("\n", index);
      tokens.lastIndex = lineEnd < 0 ? text.length : lineEnd;
      if (!close) continue;
      const lineStart = startOfLine(text, index);
      const from = lineStart ?? index;
      // Behind a field, the same comment can occur several times. There it belongs to its field.
      const name = (lineStart === null ? `${field.name}\n` : "") + text.slice(index, tokens.lastIndex);
      entries[entries.length - 1]?.comments.push({ name, from, to: tokens.lastIndex, indentation: index - from });
    } else if (!close) continue;
    else if (found === "{") {
      if (depth === 0 && !isQuoted) field.value ??= { from: index + 1 };
      depth++;
    } else if (found === "}" && depth > 0) {
      depth--;
      if (depth === 0 && !isQuoted) field.end = index + 1;
      if (depth === 0 && !isQuoted && field.value) field.value.to = index;
    } else if (depth > 0) continue;
    else if (found === '"' && !isComment) {
      isQuoted = !isQuoted;
      field.end = index + 1;
      if (isQuoted) field.value ??= { from: index + 1 };
      else if (field.value) field.value.to = index;
    } else if (isQuoted) continue;
    else if (found === "#") field.isJoined = true;
    else if (name) {
      EQUALS.lastIndex = tokens.lastIndex;
      if (isComment || !EQUALS.test(text)) {
        field.end = tokens.lastIndex;
        continue;
      }
      startField(name.toLowerCase(), startOfLine(text, index) ?? index);
      field.start = tokens.lastIndex = EQUALS.lastIndex;
    }
    else if (found === close) {
      startField("}", index + 1, index);
      [close, isComment] = ["", false];
    }
  }
  return entries;
}

/** The value of a field without its braces or quotes, or a single word without any. Null if it is neither. */
function valueOf(text: string, { start, to, value, isJoined }: Field): Range | null {
  if (isJoined || start === undefined) return null;
  if (value) return value.to === undefined ? null : { from: value.from, to: value.to };
  const bare = /^(\s*)([^\s"#%'(),={}@]+)\s*(?:[,%]|$)/u.exec(text.slice(start, to));
  if (!bare) return null;
  const from = start + bare[1]!.length;
  return { from, to: from + bare[2]!.length };
}

/**
 * The name, the value or the rest of a field, with the same part of the other field. They are compared
 * separately, so that new quotes, braces or spaces make no difference, and a name is not found in a value.
 */
function sameZone(before: string, a: Field, after: string, b: Field, position: number, side?: Side): [Range, Range] {
  const [valueA, valueB] = [valueOf(before, a), valueOf(after, b)];
  const isSingle = valueA !== null && valueB !== null;
  const cutsOf = ({ start, end = start }: Field, value: Range | null) => {
    if (isSingle && value) return [value.from, value.to];
    return start === undefined || end === undefined ? [] : [start, end];
  };
  const [cutsA, cutsB] = [cutsOf(a, valueA), cutsOf(b, valueB)];
  if (cutsA.length !== cutsB.length) return [a, b];
  // A cursor at an end of the value belongs to it, and an end of a selection to the selected text.
  const isBehind = (cut: number, i: number) => cut < position || (cut === position && (side ? side === "start" : i === 0));
  const zone = cutsA.filter(isBehind).length;
  const zoneOf = ({ from, to }: Field, cuts: number[]) => ({ from: cuts[zone - 1] ?? from, to: cuts[zone] ?? to });
  return [zoneOf(a, cutsA), zoneOf(b, cutsB)];
}

/** The start of the line if there are only spaces before the position, or else null. */
function startOfLine(text: string, position: number): number | null {
  let start = position;
  while (text[start - 1] === " " || text[start - 1] === "\t") start--;
  return start === 0 || text[start - 1] === "\n" ? start : null;
}

/** The lines between the entries, named by their text. Empty lines, and text right behind an entry, do not count. */
function linesBetween(text: string, entries: Entry[]): Comment[] {
  return entries.flatMap(({ fields }, i) => {
    const rest = i === 0 ? fields[0] : fields.find(({ name }) => name === "}");
    if (!rest) return [];
    const lines = [...text.slice(rest.from, rest.to).matchAll(/[^\n]+/g)].filter(({ 0: line }) => line.trim());
    const parts = lines.map(({ 0: line, index }) => {
      const name = line.trimStart();
      const from = rest.from + index;
      return { name, from, to: from + line.length, indentation: line.length - name.length };
    });
    return i === 0 ? parts : parts.filter(({ from }) => from > rest.from);
  });
}

/** An entry without its closing bracket and the text behind it. */
function withoutRest({ from, to, fields }: Entry): Range {
  const rest = fields.find(({ name }) => name === "}");
  return { from, to: rest ? rest.from - 1 : to };
}

/** The part with the same name and number, if there are as many of that name as before. */
function samePart<T extends Part>(a: T[], b: T[], part: T, nameOf: (part: T) => string = ({ name }) => name): T | null {
  const [sameA, sameB] = [a, b].map((parts) => parts.filter((other) => nameOf(other) === nameOf(part))) as [T[], T[]];
  return sameA.length === sameB.length ? (sameB[sameA.indexOf(part)] ?? null) : null;
}

/** The same entry. Its type can have changed. */
function sameEntry(a: Entry[], b: Entry[], entry: Entry): Entry | null {
  return samePart(a, b, entry) ?? (entry.key ? samePart(a, b, entry, ({ key }) => key) : null);
}

/** The part with a position. Between two parts, the end of a selection belongs to the first one. */
function partAt<T extends Part>(parts: T[], position: number, isEnd: boolean): T | undefined {
  const isIn = ({ from, to }: T) => (isEnd ? from < position && position <= to : from <= position && position < to);
  return parts.find(isIn) ?? parts.find(({ from, to }) => from <= position && position <= to);
}

/** How often a text occurs in another one. */
const countOf = (part: string, text: string) => text.split(part).length - 1;

/** Which end of a selection a position is. */
type Side = "start" | "end";

interface Found {
  position: number;
  isSameField: boolean;
  /** The old and the new text that the position was found in. */
  texts: [string, string];
  /** The whole old and new value, name or other zone of the field. */
  whole: [Range, Range];
}

/**
 * Finds positions again by the key of their entry and the name of their field, wherever they are now and
 * however they are laid out. If only the field is missing, the position is a guess, but in the same entry.
 * The result is null if the entry is missing. Text added at the position goes behind it, except for the
 * start of a selection.
 */
function positionFinder(before: string, after: string) {
  const [entriesA, entriesB] = [readEntries(before), readEntries(after)];
  const [linesA, linesB] = [linesBetween(before, entriesA), linesBetween(after, entriesB)];

  /** Finds a comment by its text. */
  const inSameText = (a: Comment[], b: Comment[], position: number, isEnd: boolean): Found | null => {
    // The line break belongs to a selection that ends with it.
    const partA = a.find(({ from, to }) => (isEnd ? from < position && position <= to + 1 : from <= position && position <= to));
    const partB = partA && samePart(a, b, partA);
    if (!partB) return null;
    const inText = position - partA.from - partA.indentation;
    const last = after[partB.to] === "\n" ? partB.to + 1 : partB.to;
    const found = Math.min(partB.from + Math.max(partB.indentation + inText, 0), last);
    return { position: found, isSameField: true, texts: [partA.name, partB.name], whole: [partA, partB] };
  };

  return (position: number, side?: Side): Found | null => {
    const isEnd = side === "end";
    const inLine = inSameText(linesA, linesB, position, isEnd);
    if (inLine) return inLine;
    const entryA = partAt(entriesA, position, isEnd);
    const entryB = entryA && sameEntry(entriesA, entriesB, entryA);
    if (!entryB) return null;
    const inComment = inSameText(entryA.comments, entryB.comments, position, isEnd);
    if (inComment) return inComment;

    const fieldA = partAt(entryA.fields, position, isEnd);
    const fieldB = fieldA && samePart(entryA.fields, entryB.fields, fieldA);
    let [a, b]: [Range, Range] = fieldA?.name === "}" ? [entryA, entryB] : [withoutRest(entryA), withoutRest(entryB)];
    if (fieldA && fieldB) {
      [a, b] = sameZone(before, fieldA, after, fieldB, position, side);
    }
    const whole: [Range, Range] = [a, b];
    if (fieldB) {
      // If one value is a part of the other one, only that part counts.
      const [oldPart, newPart] = [partOf(before, a, after, b), partOf(after, b, before, a)];
      if (newPart) b = newPart;
      else if (oldPart && oldPart.from <= position && position <= oldPart.to) a = oldPart;
    }
    const texts: [string, string] = [before.slice(a.from, a.to), after.slice(b.from, b.to)];
    const changes = ChangeSet.of(fieldB ? wordChanges(...texts) : lineChanges(...texts), a.to - a.from);
    const inPart = changes.mapPos(position - a.from, side === "start" ? 1 : -1);
    return { position: b.from + inPart, isSameField: !!fieldB, texts, whole };
  };
}

/** Where the text of a range is in another range, if it is there exactly once and between words. */
function partOf(text: string, range: Range, searched: string, part: Range): Range | null {
  const [longer, value] = [text.slice(range.from, range.to), searched.slice(part.from, part.to)];
  const start = longer.indexOf(value);
  if (!value || start < 0 || longer.includes(value, start + 1)) return null;
  if (isInWord(longer, start) || isInWord(longer, start + value.length)) return null;
  return { from: range.from + start, to: range.from + start + value.length };
}

/** Finds a cursor or a selection again. A selection is null if it is not certain where its text is now. */
export function fieldFinder(before: string, after: string) {
  const find = positionFinder(before, after);
  return {
    cursor: find,
    selection: (from: number, to: number): Range | null => {
      const [start, end] = [find(from, "start"), find(to, "end")];
      if (!start?.isSameField || !end?.isSameField) return null;
      const selected = before.slice(from, to);
      const [a, b] = start.whole;
      if (a.from === end.whole[0].from && partOf(before, a, before, { from, to })) {
        const only = partOf(after, b, before, { from, to });
        if (only) return only;
      }
      if (after.slice(start.position, end.position) !== selected) return null;
      // "Ann" is not the start of "Anna".
      const isSplit = isInWord(after, start.position) !== isInWord(before, from) || isInWord(after, end.position) !== isInWord(before, to);
      if (isSplit) return null;
      const [old, now] = start.texts;
      // The same first name twice, for example. Only in the same value it is clear which one it was.
      const isClear = old === now || (countOf(selected, old) <= 1 && countOf(selected, now) <= 1);
      return isClear ? { from: start.position, to: end.position } : null;
    },
  };
}

/** The entry key or field name that a line starts with. Other lines stand for themselves. */
function label(line: string): string {
  const match = /^\s*(?:@[\p{L}\p{M}\p{N}_-]+\s*[{(]\s*[^\s,]+|[\p{L}\p{M}\p{N}_-]+\s*=)/u.exec(line);
  return match ? match[0].replace(/\s/g, "").toLowerCase() : line;
}

/** Changes within a block of changed lines. A line is compared with the one that has the same label. */
function fieldChanges(a: string[], b: string[]): TextChange[] {
  const pairs = commonUnits(a.map(label), b.map(label)) ?? [];
  return changesBetween(a, b, pairs, wordChanges, wordChanges);
}

const WORDS = /(?:(?![\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}])[\p{L}\p{M}\p{N}])+|\s+|./gu;
const IN_WORD = /^(?:(?![\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}])[\p{L}\p{M}\p{N}]){2}$/u;

/** Compares two texts word by word, so that the cursor stays in the part it was in. */
function wordChanges(before: string, after: string): TextChange[] {
  // The common start and end stay as they are. Otherwise a word that got longer could be found further on.
  const change = minimalChange(before, after);
  if (!change) return [];
  if (change.from === change.to || !change.insert) return [betweenWords(before, after, change)];
  const words = (text: string) => text.match(WORDS) ?? [];
  const a = words(before.slice(change.from, change.to));
  const b = words(change.insert);
  const changes = changesBetween(a, b, commonUnits(a, b) ?? [], singleChange, () => []);
  return changes.map((inner) => shifted(inner, change.from));
}

/** Whether a position splits a word. Chinese and Japanese have no spaces, so there each character is a word. */
const isInWord = (text: string, position: number) => IN_WORD.test(text.slice(Math.max(position - 1, 0), position + 1));

/**
 * "title" and "titleaddon=x,title" start and end with the same word, so the added text could be "addon=x,title"
 * or "titleaddon=x,". Moves the text of a single addition or removal so that it does not split a word.
 */
function betweenWords(before: string, after: string, change: TextChange): TextChange {
  const isAdded = change.from === change.to;
  const longer = isAdded ? after : before;
  const length = isAdded ? change.insert.length : change.to - change.from;
  const isClean = (from: number) => !isInWord(longer, from) && !isInWord(longer, from + length);
  let from = change.from;
  while (!isClean(from) && from > 0 && longer[from - 1] === longer[from + length - 1]) from--;
  if (!isClean(from)) return change;
  return isAdded ? { from, to: from, insert: longer.slice(from, from + length) } : { from, to: from + length, insert: "" };
}

type Compare = (before: string, after: string) => TextChange[];

/** Compares the units of each pair with `ofPair`, and what is between the pairs with `ofRest`. */
function changesBetween(a: string[], b: string[], pairs: [number, number][], ofRest: Compare, ofPair: Compare): TextChange[] {
  const changes: TextChange[] = [];
  let [startA, startB, offset] = [0, 0, 0];
  const compare = (compareWith: Compare, endA: number, endB: number) => {
    const before = a.slice(startA, endA).join("");
    const found = compareWith(before, b.slice(startB, endB).join(""));
    changes.push(...found.map((change) => shifted(change, offset)));
    offset += before.length;
    [startA, startB] = [endA, endB];
  };
  for (const [pairA, pairB] of pairs) {
    compare(ofRest, pairA, pairB);
    compare(ofPair, pairA + 1, pairB + 1);
  }
  compare(ofRest, a.length, b.length);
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
