import { StringStream } from "@codemirror/language";
import type { Text } from "@codemirror/state";
import { NEXT_ENTRY, startsEntry, startState, token } from "./bibtex-language";

/** Numbers of the lines that start inside a @comment block, from `first` to `last`. */
interface Block {
  first: number;
  last: number;
}

interface CommentBlocks {
  /** In order, without overlap. */
  inside: Block[];
  /** Numbers of the lines that start with the "@comment" of a block. */
  starts: Set<number>;
}

const cache = new WeakMap<Text, CommentBlocks>();

function commentBlocks(doc: Text): CommentBlocks {
  let blocks = cache.get(doc);
  if (!blocks) cache.set(doc, (blocks = findBlocks(doc)));
  return blocks;
}

/**
 * Whether a line starts inside a @comment block. A line such as "@misc{key," starts an entry whatever
 * comes before it, except there.
 */
export function isInCommentBlock(doc: Text, lineNumber: number): boolean {
  const { inside } = commentBlocks(doc);
  let [low, high] = [0, inside.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (inside[middle]!.last < lineNumber) low = middle + 1;
    else high = middle;
  }
  return low < inside.length && inside[low]!.first <= lineNumber;
}

/** Whether a line starts with an "@comment" that really starts a block, and is not a part of a value, for example. */
export function startsCommentBlock(doc: Text, lineNumber: number): boolean {
  return commentBlocks(doc).starts.has(lineNumber);
}

/** Runs the tokenizer only around the places that mention "@comment", because most files have none. */
function findBlocks(doc: Text): CommentBlocks {
  const inside: Block[] = [];
  const starts = new Set<number>();
  let state = startState();
  let next = 1; // The first line that has not been read. `state` belongs to its start, outside of blocks.
  for (const { index } of doc.toString().matchAll(/@comment/gi)) {
    const mention = doc.lineAt(index).number;
    if (mention < next) continue;
    let number = mention;
    while (number > next && !NEXT_ENTRY.test(doc.line(number).text)) number--;
    if (number > next) state = startState();

    let block: Block | null = null;
    for (; number <= doc.lines; number++) {
      const isInside = state.type === "comment" && (state.mode === "comment" || state.mode === "open");
      if (isInside && block) block.last = number;
      else if (isInside) inside.push((block = { first: number, last: number }));
      else if (number > mention) break;
      else block = null;
      const stream = new StringStream(doc.line(number).text, 4, 2);
      while (!stream.eol()) {
        stream.start = stream.pos;
        token(stream, state);
        const startsLine = stream.string.slice(0, stream.start).trim() === "";
        if (startsLine && state.type === "comment" && startsEntry(stream, state)) starts.add(number);
      }
    }
    next = number;
  }
  return { inside, starts };
}
