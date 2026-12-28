import { closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { bracketMatching, foldGutter, foldKeymap } from "@codemirror/language";
import { highlightSelectionMatches, openSearchPanel, search, searchKeymap } from "@codemirror/search";
import { Annotation, EditorState, Transaction, type Extension } from "@codemirror/state";
import { drawSelection, EditorView, highlightActiveLine, keymap, lineNumbers } from "@codemirror/view";
import { bibtexFolding } from "./bibtex-folding";
import { bibtexLanguage } from "./bibtex-language";
import { detectLineEnding, type LineEnding } from "./line-endings";
import { minimalChange } from "./text-change";
import { obsidianTheme } from "./theme";

/** Marks changes that come from the file and not from the user. */
const fromFile = Annotation.define<boolean>();

/** The CodeMirror side of the view. It knows nothing about Obsidian. */
export class BibEditor {
  readonly view: EditorView;
  private lineEnding: LineEnding = "lf";

  /** @param onChange called after every edit by the user, and not after `load` or `update` */
  constructor(
    parent: HTMLElement,
    private readonly onChange: () => void,
  ) {
    this.view = new EditorView({ parent, state: this.createState("") });
  }

  /** Show another file. Cursor and undo history start fresh. */
  load(text: string): void {
    this.lineEnding = detectLineEnding(text);
    this.view.setState(this.createState(text));
  }

  /** Show new content of the same file. Cursor and undo history are kept. */
  update(text: string): void {
    const lineEnding = detectLineEnding(text);
    // The line separator is part of the state, so going to or from "mixed" needs a new one.
    if (lineEnding !== this.lineEnding && (lineEnding === "mixed" || this.lineEnding === "mixed")) {
      this.load(text);
      return;
    }
    this.lineEnding = lineEnding;
    const next = lineEnding === "crlf" ? text.replace(/\r\n/g, "\n") : text;
    const changes = minimalChange(this.view.state.doc.toString(), next);
    if (!changes) return;
    this.view.dispatch({ changes, annotations: [fromFile.of(true), Transaction.addToHistory.of(false)] });
  }

  /** The text as it belongs on disk, with the line endings of the loaded file. */
  getText(): string {
    // Lines are always joined with "\n" here. In a mixed file every CR is still part of its line.
    const text = this.view.state.doc.toString();
    return this.lineEnding === "crlf" ? text.replace(/\n/g, "\r\n") : text;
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

  private createState(doc: string): EditorState {
    const extensions: Extension[] = [
      obsidianTheme,
      bibtexLanguage,
      bibtexFolding,
      lineNumbers(),
      foldGutter(),
      bracketMatching(),
      closeBrackets(),
      history(),
      drawSelection(),
      highlightActiveLine(),
      highlightSelectionMatches(),
      search({ top: true }),
      EditorView.lineWrapping,
      keymap.of([...closeBracketsKeymap, ...foldKeymap, ...searchKeymap, ...historyKeymap, ...defaultKeymap, indentWithTab]),
      EditorView.updateListener.of((update) => {
        if (update.docChanged && !update.transactions.some((tr) => tr.annotation(fromFile))) this.onChange();
      }),
    ];
    // CodeMirror splits on LF, CRLF and CR by default. That would lose the difference in a mixed file.
    if (this.lineEnding === "mixed") extensions.push(EditorState.lineSeparator.of("\n"));
    return EditorState.create({ doc, extensions });
  }
}
