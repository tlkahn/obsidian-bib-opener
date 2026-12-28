import { foldedRanges, foldService, StringStream, unfoldEffect } from "@codemirror/language";
import { EditorState, type Extension, type StateEffect, type Text } from "@codemirror/state";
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
      const startsNext = style === "keyword" || (state.type === "comment" && state.mode === "open");
      if (startsNext && number > first.number) return opened ? range(first.to, lastText) : null;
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

/**
 * CodeMirror keeps a fold through changes, even if its text now means something else. Whoever deletes such
 * a fold would delete entries without having seen them. So a fold stays only if it is still the one that
 * folding its entry gives.
 */
const openOutdatedFolds = EditorState.transactionExtender.of((transaction) => {
  const { changes, newDoc, startState } = transaction;
  const folds = foldedRanges(startState);
  if (!transaction.docChanged || folds.size === 0) return null;
  const effects: StateEffect<unknown>[] = [];
  folds.between(0, startState.doc.length, (oldFrom, oldTo) => {
    if (!changes.touchesRange(startState.doc.lineAt(oldFrom).from, oldTo)) return;
    // The same mapping that the fold itself goes through.
    folds.map(changes).between(changes.mapPos(oldFrom, -1), changes.mapPos(oldTo, 1), (from, to) => {
      const current = entryFoldRange(newDoc, newDoc.lineAt(from).from);
      if (current?.from !== from || current.to !== to) effects.push(unfoldEffect.of({ from, to }));
    });
  });
  return { effects };
});

export const bibtexFolding: Extension = [
  foldService.of((state, lineStart) => entryFoldRange(state.doc, lineStart)),
  openOutdatedFolds,
];
