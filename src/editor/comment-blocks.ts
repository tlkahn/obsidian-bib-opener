import { StringStream } from "@codemirror/language";
import type { Text } from "@codemirror/state";
import { NEXT_ENTRY, startState, token } from "./bibtex-language";

/** Numbers of the lines that start inside a @comment block, from `first` to `last`. */
interface Block {
  first: number;
  last: number;
}

const cache = new WeakMap<Text, Block[]>();

/**
 * Whether a line starts inside a @comment block. A line such as "@misc{key," starts an entry whatever
 * comes before it, except there.
 */
export function isInCommentBlock(doc: Text, lineNumber: number): boolean {
  let blocks = cache.get(doc);
  if (!blocks) cache.set(doc, (blocks = findBlocks(doc)));
  return blocks.some(({ first, last }) => first <= lineNumber && lineNumber <= last);
}

/** Runs the tokenizer only around the places that mention "@comment", because most files have none. */
function findBlocks(doc: Text): Block[] {
  const blocks: Block[] = [];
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
      else if (isInside) blocks.push((block = { first: number, last: number }));
      else if (number > mention) break;
      else block = null;
      const stream = new StringStream(doc.line(number).text, 4, 2);
      while (!stream.eol()) {
        stream.start = stream.pos;
        token(stream, state);
      }
    }
    next = number;
  }
  return blocks;
}
