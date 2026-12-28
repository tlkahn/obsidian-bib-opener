import { foldedRanges, foldEffect, foldService, StringStream, unfoldEffect } from "@codemirror/language";
import { EditorSelection, EditorState, Prec, type Extension, type StateEffect, type Text } from "@codemirror/state";
import { keymap, type EditorView } from "@codemirror/view";
import { NEXT_ENTRY, startState, token } from "./bibtex-language";

/** The part of an entry that folding hides: from the end of its first line to its closing bracket. */
export function entryFoldRange(doc: Text, lineStart: number): { from: number; to: number } | null {
  const first = doc.lineAt(lineStart);
  // Other lines with "@" can be part of a value. Only the text before them would tell.
  if (!NEXT_ENTRY.test(first.text)) return null;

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
  const mapped = folds.map(changes);
  folds.between(0, startState.doc.length, (oldFrom, oldTo) => {
    if (!changes.touchesRange(startState.doc.lineAt(oldFrom).from, oldTo)) return;
    mapped.between(changes.mapPos(oldFrom, -1), changes.mapPos(oldTo, 1), (from, to) => {
      const current = entryFoldRange(newDoc, newDoc.lineAt(from).from);
      if (current?.from !== from || current.to !== to) effects.push(unfoldEffect.of({ from, to }));
    });
  });
  return { effects };
});

/** A cursor inside a fold would edit text that nobody sees. It moves to the end of the visible line. */
const keepCursorVisible = EditorState.transactionFilter.of((transaction) => {
  const folded = transaction.effects.flatMap((effect) => (effect.is(foldEffect) ? [effect.value] : []));
  if (folded.length === 0) return transaction;
  const selection = transaction.newSelection;
  const visible = (position: number) => folded.find(({ from, to }) => from < position && position < to)?.from ?? position;
  if (selection.ranges.every(({ anchor, head }) => visible(anchor) === anchor && visible(head) === head)) return transaction;
  const ranges = selection.ranges.map(({ anchor, head }) => EditorSelection.range(visible(anchor), visible(head)));
  return [transaction, { selection: EditorSelection.create(ranges, selection.mainIndex), sequential: true }];
});

/** Commands for whole lines would cut a folded entry apart. So they only open the folds at first. */
function openFoldsAround(view: EditorView): boolean {
  const { doc, selection } = view.state;
  const effects: StateEffect<unknown>[] = [];
  foldedRanges(view.state).between(0, doc.length, (from, to) => {
    const isNear = selection.ranges.some((range) => {
      const above = Math.max(doc.lineAt(range.from).number - 1, 1);
      const below = Math.min(doc.lineAt(range.to).number + 1, doc.lines);
      return from <= doc.line(below).to && to >= doc.line(above).from;
    });
    if (isNear) effects.push(unfoldEffect.of({ from, to }));
  });
  if (effects.length === 0) return false;
  view.dispatch({ effects });
  return true;
}

const lineCommandKeys = ["Alt-ArrowUp", "Alt-ArrowDown", "Shift-Alt-ArrowUp", "Shift-Alt-ArrowDown", "Shift-Mod-k"];

export const bibtexFolding: Extension = [
  keepCursorVisible,
  Prec.high(keymap.of(lineCommandKeys.map((key) => ({ key, run: openFoldsAround })))),
  foldService.of((state, lineStart) => entryFoldRange(state.doc, lineStart)),
  openOutdatedFolds,
];
