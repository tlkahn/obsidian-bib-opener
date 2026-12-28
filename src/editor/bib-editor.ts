import { closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { bracketMatching, foldedRanges, foldGutter, foldKeymap, unfoldEffect } from "@codemirror/language";
import { highlightSelectionMatches, openSearchPanel, searchKeymap } from "@codemirror/search";
import { Annotation, Compartment, EditorSelection, EditorState, type ChangeSet, type StateEffect } from "@codemirror/state";
import { drawSelection, EditorView, highlightActiveLine, keymap, lineNumbers } from "@codemirror/view";
import { bibtexColors } from "./bibtex-colors";
import { bibtexFolding } from "./bibtex-folding";
import { bibtexLanguage } from "./bibtex-language";
import { lineBreaks, readLineBreaks, setLineBreaks, writeLineBreaks } from "./line-breaks";
import { literalSearch } from "./literal-search";
import { lineChanges } from "./text-change";
import { obsidianTheme } from "./theme";

/** Marks changes that come from the file and not from the user. */
const fromFile = Annotation.define<boolean>();

/** Like EditorSelection.map, which returns a range that ends before it starts if its text was replaced. */
function mapSelection(selection: EditorSelection, changes: ChangeSet): EditorSelection {
  const ranges = selection.ranges.map(({ empty, from, to, anchor, head }) => {
    if (empty) return EditorSelection.cursor(changes.mapPos(head, -1));
    const start = changes.mapPos(from, 1);
    const end = changes.mapPos(to, -1);
    if (start >= end) return EditorSelection.cursor(end);
    return anchor < head ? EditorSelection.range(start, end) : EditorSelection.range(end, start);
  });
  return EditorSelection.create(ranges, selection.mainIndex);
}

/** The CodeMirror side of the view. It knows nothing about Obsidian. */
export class BibEditor {
  readonly view: EditorView;
  private readonly history = new Compartment();

  /** @param onChange called after every edit by the user, and not after `load` or `update` */
  constructor(
    parent: HTMLElement,
    private readonly onChange: () => void,
  ) {
    this.view = new EditorView({ parent, state: this.createState("") });
  }

  /** Show another file. Cursor and undo history start fresh. */
  load(content: string): void {
    this.view.setState(this.createState(content));
  }

  /**
   * Show new content of the same file. The cursor stays where it was in the text. The undo history ends:
   * BibTeX repeats lines so often that an old undo step could be applied to the wrong entry.
   */
  update(content: string): void {
    if (content === this.getText()) return;
    const { text, breaks } = readLineBreaks(content);
    const { state } = this.view;
    const { doc } = state;
    const changes = state.changes(lineChanges(doc.toString(), text) ?? { from: 0, to: doc.length, insert: text });
    // A fold would grow over text that is added in it. Deleting the fold would then delete unseen entries.
    const unfold: StateEffect<unknown>[] = [];
    foldedRanges(state).between(0, doc.length, (from, to) => {
      if (changes.touchesRange(from, to)) unfold.push(unfoldEffect.of({ from, to }));
    });
    this.view.dispatch({ effects: unfold });
    this.view.dispatch({
      changes,
      selection: mapSelection(state.selection, changes),
      effects: [setLineBreaks.of(breaks), this.history.reconfigure([])],
      annotations: fromFile.of(true),
    });
    this.view.dispatch({ effects: this.history.reconfigure(history()) });
  }

  /** The content as it belongs on disk, with the line breaks of the loaded file. */
  getText(): string {
    return writeLineBreaks(this.view.state);
  }

  /** The text with "\n" as the only line break. */
  get text(): string {
    return this.view.state.doc.toString();
  }

  /** Zero-based. */
  get cursorLine(): number {
    const { doc, selection } = this.view.state;
    return doc.lineAt(selection.main.head).number - 1;
  }

  /** @param line zero-based, as in Obsidian's ephemeral state. Clamped to the document. */
  goToLine(line: number): void {
    const { doc } = this.view.state;
    const { from } = doc.line(Math.min(Math.max(line + 1, 1), doc.lines));
    this.view.dispatch({ selection: { anchor: from }, effects: EditorView.scrollIntoView(from, { y: "center" }) });
  }

  openSearch(): void {
    openSearchPanel(this.view);
  }

  focus(): void {
    this.view.focus();
  }

  destroy(): void {
    this.view.destroy();
  }

  private createState(content: string): EditorState {
    const { text, breaks } = readLineBreaks(content);
    return EditorState.create({
      doc: text,
      extensions: [
        obsidianTheme,
        lineBreaks(breaks),
        bibtexLanguage,
        bibtexColors,
        bibtexFolding,
        lineNumbers(),
        foldGutter(),
        bracketMatching({ brackets: "{}" }), // Parentheses in values are often unpaired: 1) 2)
        closeBrackets(),
        this.history.of(history()),
        drawSelection(),
        highlightActiveLine(),
        highlightSelectionMatches(),
        literalSearch,
        EditorState.allowMultipleSelections.of(true),
        EditorView.lineWrapping,
        keymap.of([...closeBracketsKeymap, ...foldKeymap, ...searchKeymap, ...historyKeymap, ...defaultKeymap, indentWithTab]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && !update.transactions.some((tr) => tr.annotation(fromFile))) this.onChange();
        }),
      ],
    });
  }
}
