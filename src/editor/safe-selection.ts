import { moveLineDown, moveLineUp } from "@codemirror/commands";
import { EditorSelection, EditorState, type ChangeSet, type Extension } from "@codemirror/state";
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

/** Moving lines throws if one of several ranges is already at the edge of the document. */
function unlessAtEdge(command: Command, edge: (state: EditorState) => number): Command {
  return (view) => {
    const { doc, selection } = view.state;
    const line = edge(view.state);
    const blocked = selection.ranges.some(({ from, to }) => doc.lineAt(from).number <= line && line <= doc.lineAt(to).number);
    return selection.ranges.length > 1 && blocked ? true : command(view);
  };
}

/** Has to come before the default keymap. */
export const safeSelection: Extension = [
  EditorState.allowMultipleSelections.of(true),
  EditorState.transactionFilter.of((transaction) => {
    if (!transaction.docChanged || transaction.selection) return transaction;
    const { selection } = transaction.startState;
    const inverted = selection.map(transaction.changes).ranges.some(({ from, to }) => from > to);
    if (!inverted) return transaction;
    return [transaction, { selection: mapSelection(selection, transaction.changes), sequential: true }];
  }),
  keymap.of([
    { key: "Alt-ArrowUp", run: unlessAtEdge(moveLineUp, () => 1) },
    { key: "Alt-ArrowDown", run: unlessAtEdge(moveLineDown, (state) => state.doc.lines) },
  ]),
];
