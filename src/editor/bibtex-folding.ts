import { foldedRanges, foldEffect, foldService, StringStream, unfoldEffect } from "@codemirror/language";
import {
  EditorSelection,
  EditorState,
  Prec,
  type Extension,
  type SelectionRange,
  type StateEffect,
  type Text,
} from "@codemirror/state";
import { Decoration, EditorView, keymap, type DecorationSet } from "@codemirror/view";
import { NEXT_ENTRY, startsEntry, startState, token } from "./bibtex-language";
import { isInCommentBlock } from "./comment-blocks";

/** The part of an entry that folding hides: from the end of its first line to its closing bracket. */
export function entryFoldRange(doc: Text, lineStart: number): { from: number; to: number } | null {
  const first = doc.lineAt(lineStart);
  // Other lines with "@" can be part of a value. Only the text before them would tell.
  if (!NEXT_ENTRY.test(first.text) || isInCommentBlock(doc, first.number)) return null;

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
      if (startsEntry(stream, state) && number > first.number) return opened ? range(first.to, lastText) : null;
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
    const isTouched = changes.touchesRange(startState.doc.lineAt(oldFrom).from, oldTo);
    // A change far above can put the first line into a comment block.
    if (!isTouched && !isInCommentBlock(newDoc, newDoc.lineAt(changes.mapPos(oldFrom)).number)) return;
    mapped.between(changes.mapPos(oldFrom, -1), changes.mapPos(oldTo, 1), (from, to) => {
      const current = entryFoldRange(newDoc, newDoc.lineAt(from).from);
      if (current?.from !== from || current.to !== to) effects.push(unfoldEffect.of({ from, to }));
    });
  });
  return { effects };
});

/** Finds the fold that hides a position. The ends of a fold are visible. */
function foldAround(folds: DecorationSet, position: number): { from: number; to: number } | null {
  let found: { from: number; to: number } | null = null;
  folds.between(position, position, (from, to) => {
    if (from < position && position < to) found = { from, to };
  });
  return found;
}

/**
 * A cursor inside a new fold would edit text that nobody sees. It moves to the end of the visible line. A
 * selection that ends in the fold becomes a cursor too: moving its end would select more than before.
 */
const keepCursorVisible = EditorState.transactionFilter.of((transaction) => {
  const folded = transaction.effects.flatMap((effect) => (effect.is(foldEffect) ? [effect.value] : []));
  if (folded.length === 0) return transaction;
  const folds = Decoration.set(folded.map(({ from, to }) => Decoration.replace({}).range(from, to)), true);
  const visible = (position: number) => foldAround(folds, position)?.from ?? position;
  const selection = transaction.newSelection;
  const isVisible = ({ anchor, head }: SelectionRange) => visible(anchor) === anchor && visible(head) === head;
  if (selection.ranges.every(isVisible)) return transaction;
  const ranges = selection.ranges.map((range) => {
    if (isVisible(range)) return range;
    // Right behind the fold, Backspace would delete hidden text.
    const hiding = foldAround(folds, range.anchor);
    return EditorSelection.cursor(hiding && range.head === hiding.to ? hiding.from : visible(range.head));
  });
  return [transaction, { selection: EditorSelection.create(ranges, selection.mainIndex), sequential: true }];
});

/** CodeMirror opens a fold when the main cursor enters it. This does the same for all other ends of selections. */
const openFoldsAtCursors = EditorState.transactionExtender.of((transaction) => {
  const folds = foldedRanges(transaction.startState).map(transaction.changes);
  if (!transaction.selection || folds.size === 0) return null;
  const touched = transaction.newSelection.ranges.flatMap(({ anchor, head }) => [anchor, head].map((end) => foldAround(folds, end)));
  return { effects: unfoldAll(touched.filter((fold) => fold !== null)) };
});

function unfoldAll(folds: { from: number; to: number }[]): StateEffect<unknown>[] {
  return [...new Map(folds.map((fold) => [fold.from, fold])).values()].map((fold) => unfoldEffect.of(fold));
}

/**
 * An edit by the user that would change only a part of what a fold hides opens the fold instead, whatever
 * command it comes from. The next key press then acts on visible text. "Replace" and undo are meant to
 * reach everything, and so are changes of the file from outside.
 */
const revealBeforeEdit = EditorState.transactionFilter.of((transaction) => {
  const isEdit = ["input", "delete", "move"].some((event) => transaction.isUserEvent(event));
  if (!transaction.docChanged || !isEdit || transaction.isUserEvent("input.replace")) return transaction;
  const folds = foldedRanges(transaction.startState);
  const partly: { from: number; to: number }[] = [];
  transaction.changes.iterChangedRanges((from, to) => {
    folds.between(from, to, (foldFrom, foldTo) => {
      const isInside = from < foldTo && to > foldFrom;
      const isWhole = from <= foldFrom && to >= foldTo;
      if (isInside && !isWhole) partly.push({ from: foldFrom, to: foldTo });
    });
  }, true);
  return partly.length > 0 ? { effects: unfoldAll(partly), scrollIntoView: true } : transaction;
});

/**
 * Commands for whole lines would cut a folded entry apart. So they only open the folds at first.
 * @param margin how many lines above and below the selection the command touches
 */
function openFoldsNear(view: EditorView, margin: number): boolean {
  const { doc, selection } = view.state;
  const folds = foldedRanges(view.state);
  const near: { from: number; to: number }[] = [];
  for (const range of selection.ranges) {
    const above = doc.line(Math.max(doc.lineAt(range.from).number - margin, 1));
    const below = doc.line(Math.min(doc.lineAt(range.to).number + margin, doc.lines));
    folds.between(above.from, below.to, (from, to) => void near.push({ from, to }));
  }
  if (near.length === 0) return false;
  view.dispatch({ effects: unfoldAll(near) });
  return true;
}

/** Without a selection, "cut" and "copy" take the whole line. */
function openFoldBeforeCopy(event: ClipboardEvent, view: EditorView): boolean {
  const opened = view.state.selection.ranges.every(({ empty }) => empty) && openFoldsNear(view, 0);
  if (opened) event.preventDefault();
  return opened;
}

const lineCommandKeys = ["Alt-ArrowUp", "Alt-ArrowDown", "Shift-Alt-ArrowUp", "Shift-Alt-ArrowDown", "Shift-Mod-k"];

export const bibtexFolding: Extension = [
  keepCursorVisible,
  openFoldsAtCursors,
  revealBeforeEdit,
  Prec.high(keymap.of(lineCommandKeys.map((key) => ({ key, run: (view) => openFoldsNear(view, 1) })))),
  EditorView.domEventHandlers({ cut: openFoldBeforeCopy, copy: openFoldBeforeCopy }),
  foldService.of((state, lineStart) => entryFoldRange(state.doc, lineStart)),
  openOutdatedFolds,
];
