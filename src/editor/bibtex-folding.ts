import { foldService, StringStream } from "@codemirror/language";
import type { Text } from "@codemirror/state";
import { startState, token } from "./bibtex-language";

/** The part of an entry that folding hides: from the end of its first line to its closing bracket. */
export function entryFoldRange(doc: Text, lineStart: number): { from: number; to: number } | null {
  const first = doc.lineAt(lineStart);
  if (!/^\s*@/.test(first.text)) return null;

  const state = startState();
  let opened = false;
  let lastText = first.to;
  for (let number = first.number; number <= doc.lines; number++) {
    const line = doc.line(number);
    const stream = new StringStream(line.text, 4, 2);
    while (!stream.eol()) {
      stream.start = stream.pos;
      const style = token(stream, state);
      // An open entry ends where the next one starts.
      if (style === "keyword" && number > first.number) return opened ? range(first.to, lastText) : null;
      if (state.mode !== "outside") opened ||= state.mode !== "open";
      else if (style !== null) return opened && number > first.number ? range(first.to, line.from + stream.pos - 1) : null;
    }
    if (line.text.trim()) lastText = line.to;
  }
  return opened ? range(first.to, lastText) : null;
}

function range(from: number, to: number): { from: number; to: number } | null {
  return to > from ? { from, to } : null;
}

export const bibtexFolding = foldService.of((state, lineStart) => entryFoldRange(state.doc, lineStart));
