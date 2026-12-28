import { invertedEffects } from "@codemirror/commands";
import { RangeSet, RangeValue, StateEffect, StateField, type ChangeSet, type EditorState, type Extension, type Range } from "@codemirror/state";

/*
 * CodeMirror documents know only one kind of line break. This keeps the original kinds beside the
 * document, so that a file with mixed line endings can be written back as it was.
 */

export type LineBreak = "\n" | "\r\n" | "\r";

class BreakMark extends RangeValue {
  // Text typed at either side of the line break does not become part of the mark.
  startSide = 1;
  endSide = -1;
  constructor(readonly lineBreak: LineBreak) {
    super();
  }
  eq(other: BreakMark): boolean {
    return this.lineBreak === other.lineBreak;
  }
}

export interface LineBreaks {
  /** The most common kind. New lines get it too. */
  common: LineBreak;
  /** One mark on every "\n" of the document that stands for another kind. */
  others: RangeSet<BreakMark>;
}

const noMarks: RangeSet<BreakMark> = RangeSet.of<BreakMark>([]);

/** Splits file content into a text with only "\n" and the line breaks it had. */
export function readLineBreaks(content: string): { text: string; breaks: LineBreaks } {
  if (!content.includes("\r")) return { text: content, breaks: { common: "\n", others: noMarks } };
  const found: { at: number; lineBreak: LineBreak }[] = [];
  const count = { "\n": 0, "\r\n": 0, "\r": 0 };
  let removed = 0;
  const text = content.replace(/\r\n|\r|\n/g, (match, offset: number) => {
    const lineBreak = match as LineBreak;
    found.push({ at: offset - removed, lineBreak });
    count[lineBreak]++;
    removed += match.length - 1;
    return "\n";
  });
  let common: LineBreak = "\n";
  for (const kind of ["\r\n", "\r"] as const) if (count[kind] > count[common]) common = kind;
  const marks = found
    .filter(({ lineBreak }) => lineBreak !== common)
    .map(({ at, lineBreak }) => new BreakMark(lineBreak).range(at, at + 1));
  return { text, breaks: { common, others: RangeSet.of(marks) } };
}

/** The file content for a state, with every line break as it was. */
export function writeLineBreaks(state: EditorState): string {
  const text = state.doc.toString();
  const { common, others } = state.field(lineBreaksField);
  if (others.size === 0) return common === "\n" ? text : text.replace(/\n/g, common);

  const lines = text.split("\n");
  const cursor = others.iter();
  let position = 0;
  const breaks = lines.slice(1).map((_, i) => {
    position += (lines[i]?.length ?? 0) + 1;
    if (cursor.value && cursor.to === position) {
      const { lineBreak } = cursor.value;
      cursor.next();
      return lineBreak;
    }
    return common;
  });
  return lines
    .map((line, i) => {
      // An empty line between CR and LF would vanish, because the two read as one CRLF.
      const collides = breaks[i] === "\r" && lines[i + 1] === "" && breaks[i + 1] === "\n";
      return line + (collides ? "\r\n" : (breaks[i] ?? ""));
    })
    .join("");
}

/** Replaces all line breaks. */
export const setLineBreaks = StateEffect.define<LineBreaks>();

/** Above this many changes, building all marks anew is faster than mapping them. */
const MANY_CHANGES = 100;

function mapMarks(marks: RangeSet<BreakMark>, changes: ChangeSet): RangeSet<BreakMark> {
  if (marks.size === 0) return marks;
  const removed: { from: number; to: number }[] = [];
  let count = 0;
  changes.iterChangedRanges((from, to) => {
    count++;
    if (from < to) removed.push({ from, to });
  });
  if (count > MANY_CHANGES) return rebuildMarks(marks, changes);
  // The undo history keeps a version for every key press. Mapping shares most of the marks between them.
  // It would also keep a mark if its line break was replaced and not just deleted. So those go first.
  for (const { from, to } of removed) {
    marks = marks.update({ filterFrom: from, filterTo: to, filter: (at) => at < from || at >= to });
  }
  return marks.map(changes);
}

/** Moves the marks in one pass. */
function rebuildMarks(marks: RangeSet<BreakMark>, changes: ChangeSet): RangeSet<BreakMark> {
  const mapped: Range<BreakMark>[] = [];
  const cursor = marks.iter();
  let shift = 0;
  const keepUntil = (end: number) => {
    for (; cursor.value && cursor.from < end; cursor.next()) mapped.push(cursor.value.range(cursor.from + shift, cursor.to + shift));
  };
  changes.iterChangedRanges((from, to, _newFrom, newTo) => {
    keepUntil(from);
    while (cursor.value && cursor.from < to) cursor.next();
    shift = newTo - to;
  }, true);
  keepUntil(Infinity);
  return RangeSet.of(mapped);
}

const lineBreaksField = StateField.define<LineBreaks>({
  create: () => ({ common: "\n", others: noMarks }),
  update(value, transaction) {
    const others = transaction.docChanged ? mapMarks(value.others, transaction.changes) : value.others;
    let next = others === value.others ? value : { common: value.common, others };
    for (const effect of transaction.effects) if (effect.is(setLineBreaks)) next = effect.value;
    return next;
  },
});

/**
 * Undo brings back the complete earlier value. That is only right if every change of the document is in
 * the history, or clears it. See BibEditor.update.
 */
export function lineBreaks(initial: LineBreaks): Extension {
  return [
    lineBreaksField.init(() => initial),
    invertedEffects.of((transaction) => {
      const before = transaction.startState.field(lineBreaksField);
      return before === transaction.state.field(lineBreaksField) ? [] : [setLineBreaks.of(before)];
    }),
  ];
}
