import { moveLineDown, moveLineUp } from "@codemirror/commands";
import {
  EditorSelection,
  EditorState,
  findClusterBreak,
  type ChangeSet,
  type Extension,
  type SelectionRange,
  type Text,
} from "@codemirror/state";
import { keymap, type Command } from "@codemirror/view";

/**
 * Like EditorSelection.map. That one returns a range that ends before it starts if both ends were inside
 * replaced text, and the next edit then throws.
 */
export function mapSelection(selection: EditorSelection, changes: ChangeSet): EditorSelection {
  const ranges = selection.ranges.map(({ empty, from, to, anchor, head }) => {
    if (empty) return EditorSelection.cursor(changes.mapPos(head, -1));
    const start = changes.mapPos(from, 1);
    const end = changes.mapPos(to, -1);
    if (start >= end) return EditorSelection.cursor(end);
    return anchor < head ? EditorSelection.range(start, end) : EditorSelection.range(end, start);
  });
  return EditorSelection.create(ranges, selection.mainIndex);
}

/** Moves a position out of the middle of a character that is two units long, such as 𠀀. */
function outOfCharacter(doc: Text, position: number): number {
  return /^[\uD800-\uDBFF][\uDC00-\uDFFF]$/.test(doc.sliceString(position - 1, position + 1)) ? position + 1 : position;
}

/** Moves the ends of a selection out of the middle of a letter with an accent, for example. */
export function outOfLetters({ main }: EditorSelection, text: string): EditorSelection {
  const outOfLetter = (position: number) => {
    if (position === 0 || position === text.length) return position;
    return Math.max(position, findClusterBreak(text, findClusterBreak(text, position, false)));
  };
  const [anchor, head] = [outOfLetter(main.anchor), outOfLetter(main.head)];
  return anchor === main.anchor && head === main.head ? EditorSelection.single(anchor, head) : EditorSelection.single(head);
}

/** Moving lines throws if one of several ranges is already at the edge of the document. */
function unlessAtEdge(command: Command, edge: (state: EditorState) => number): Command {
  return (view) => {
    const { doc, selection } = view.state;
    const line = edge(view.state);
    // The line break at the end of a range belongs to the line above, as in the commands.
    const lastLine = ({ from, to }: SelectionRange) => doc.lineAt(from < to && doc.lineAt(to).from === to ? to - 1 : to).number;
    const blocked = selection.ranges.some((range) => doc.lineAt(range.from).number <= line && line <= lastLine(range));
    return selection.ranges.length > 1 && blocked ? true : command(view);
  };
}

/** Has to come before the default keymap. */
export const safeSelection: Extension = [
  EditorState.allowMultipleSelections.of(true),
  EditorState.transactionFilter.of((transaction) => {
    if (!transaction.docChanged && !transaction.selection) return transaction;
    const { changes, newDoc, startState } = transaction;
    const planned = transaction.selection ?? startState.selection.map(changes);
    const isSafe = (position: number) => outOfCharacter(newDoc, position) === position;
    if (planned.ranges.every(({ from, to, anchor, head }) => from <= to && isSafe(anchor) && isSafe(head))) return transaction;

    const mapped = transaction.selection ?? mapSelection(startState.selection, changes);
    const ranges = mapped.ranges.map(({ anchor, head }) =>
      EditorSelection.range(outOfCharacter(newDoc, anchor), outOfCharacter(newDoc, head)),
    );
    return [transaction, { selection: EditorSelection.create(ranges, mapped.mainIndex), sequential: true }];
  }),
  keymap.of([
    { key: "Alt-ArrowUp", run: unlessAtEdge(moveLineUp, () => 1) },
    { key: "Alt-ArrowDown", run: unlessAtEdge(moveLineDown, (state) => state.doc.lines) },
  ]),
];
