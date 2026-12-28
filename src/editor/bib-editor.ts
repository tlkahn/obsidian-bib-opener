import { closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { bracketMatching, foldGutter, foldKeymap } from "@codemirror/language";
import { highlightSelectionMatches, openSearchPanel, search, searchKeymap } from "@codemirror/search";
import { Annotation, Compartment, EditorState, Transaction } from "@codemirror/state";
import { drawSelection, EditorView, highlightActiveLine, keymap, lineNumbers } from "@codemirror/view";
import { bibtexColors } from "./bibtex-colors";
import { bibtexFolding } from "./bibtex-folding";
import { bibtexLanguage } from "./bibtex-language";
import { lineBreaks, readLineBreaks, setLineBreaks, writeLineBreaks } from "./line-breaks";
import { lineChanges } from "./text-change";
import { obsidianTheme } from "./theme";

/** Marks changes that come from the file and not from the user. */
const fromFile = Annotation.define<boolean>();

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

  /** Show new content of the same file. Cursor and undo history are kept. */
  update(content: string): void {
    const { text, breaks } = readLineBreaks(content);
    const { doc } = this.view.state;
    const changes = lineChanges(doc.toString(), text);
    if (!changes) {
      // Undo steps cannot be placed in a text this different. They could damage other entries.
      this.view.dispatch({ effects: this.history.reconfigure([]) });
    }
    this.view.dispatch({
      changes: changes ?? { from: 0, to: doc.length, insert: text },
      effects: setLineBreaks.of(breaks),
      annotations: [fromFile.of(true), Transaction.addToHistory.of(false)],
    });
    if (!changes) this.view.dispatch({ effects: this.history.reconfigure(history()) });
  }

  /** The content as it belongs on disk, with the line breaks of the loaded file. */
  getText(): string {
    return writeLineBreaks(this.view.state);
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
        bracketMatching(),
        closeBrackets(),
        this.history.of(history()),
        drawSelection(),
        highlightActiveLine(),
        highlightSelectionMatches(),
        search({ top: true }),
        EditorView.lineWrapping,
        keymap.of([...closeBracketsKeymap, ...foldKeymap, ...searchKeymap, ...historyKeymap, ...defaultKeymap, indentWithTab]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && !update.transactions.some((tr) => tr.annotation(fromFile))) this.onChange();
        }),
      ],
    });
  }
}
