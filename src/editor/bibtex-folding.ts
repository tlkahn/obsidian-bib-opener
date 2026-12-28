import { foldService } from "@codemirror/language";
import type { Text } from "@codemirror/state";

const ENTRY = /^\s*@(\w+)\s*([{(])/;

/** The part of an entry that folding hides: from the end of its first line to its closing bracket. */
export function entryFoldRange(doc: Text, lineStart: number): { from: number; to: number } | null {
  const first = doc.lineAt(lineStart);
  const match = ENTRY.exec(first.text);
  if (!match) return null;
  const isComment = match[1]?.toLowerCase() === "comment";
  if (isComment && match[2] !== "{") return null;
  const parenthesis = match[2] === "(";

  let depth = parenthesis ? 0 : 1;
  let quoted = false;
  let lastText = first.to;
  let position = match[0].length;
  for (let number = first.number; number <= doc.lines; number++) {
    const { text, from, to } = doc.line(number);
    // An open entry ends where the next one starts, as in the highlighter.
    if (number > first.number && !isComment && /^@\w+\s*[{(]/.test(text)) break;
    for (let i = position; i < text.length; i++) {
      const char = text[i];
      if (char === "{") depth++;
      else if (char === "}") depth--;
      else if (char === '"' && depth === 0) quoted = !quoted;
      const closed = parenthesis ? char === ")" && depth === 0 && !quoted : depth === 0;
      if (closed) return number === first.number ? null : { from: first.to, to: from + i };
    }
    position = 0;
    if (text.trim()) lastText = to;
  }
  return lastText > first.to ? { from: first.to, to: lastText } : null;
}

export const bibtexFolding = foldService.of((state, lineStart) => entryFoldRange(state.doc, lineStart));
