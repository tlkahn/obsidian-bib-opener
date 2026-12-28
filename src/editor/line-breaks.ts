import { invertedEffects } from "@codemirror/commands";
import { RangeSet, RangeValue, StateEffect, StateField, type EditorState, type Extension } from "@codemirror/state";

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
  const plain = (from: number, to: number) => {
    const part = text.slice(from, to);
    return common === "\n" ? part : part.replace(/\n/g, common);
  };
  let content = "";
  let position = 0;
  for (const cursor = others.iter(); cursor.value; cursor.next()) {
    content += plain(position, cursor.from) + cursor.value.lineBreak;
    position = cursor.to;
  }
  return content + plain(position, text.length);
}

/** Replaces all line breaks. */
export const setLineBreaks = StateEffect.define<LineBreaks>();

const lineBreaksField = StateField.define<LineBreaks>({
  create: () => ({ common: "\n", others: noMarks }),
  update(value, transaction) {
    const others = transaction.docChanged ? value.others.map(transaction.changes) : value.others;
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
