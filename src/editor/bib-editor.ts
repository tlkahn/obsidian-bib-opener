import { closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { bracketMatching, foldGutter, foldKeymap, syntaxTree, type MatchResult } from "@codemirror/language";
import { highlightSelectionMatches, openSearchPanel, searchKeymap } from "@codemirror/search";
import {
  Annotation,
  Compartment,
  EditorSelection,
  EditorState,
  type ChangeSet,
  type Extension,
  type Range,
} from "@codemirror/state";
import { Decoration, drawSelection, EditorView, highlightActiveLine, keymap, lineNumbers } from "@codemirror/view";
import { bibtexColors } from "./bibtex-colors";
import { bibtexFolding } from "./bibtex-folding";
import { bibtexLanguage } from "./bibtex-language";
import { lineBreaks, readLineBreaks, setLineBreaks, writeLineBreaks } from "./line-breaks";
import { literalSearch } from "./literal-search";
import { mapSelection, safeSelection } from "./safe-selection";
import { fieldFinder, lineChanges } from "./text-change";
import { obsidianTheme } from "./theme";

/** Marks changes that come from the file and not from the user. */
const fromFile = Annotation.define<boolean>();

export interface EditorOptions {
  lineWrapping: boolean;
  lineNumbers: boolean;
}

const optionExtensions = (options: EditorOptions): Extension => [
  options.lineNumbers ? lineNumbers() : [],
  options.lineWrapping ? EditorView.lineWrapping : [],
];

/**
 * Where to continue after the file has changed. Only the main selection stays, because further cursors
 * could end up in other entries, where the user does not expect to type.
 */
function selectionAfterUpdate({ doc, selection: { main } }: EditorState, changes: ChangeSet, text: string): EditorSelection {
  const before = doc.toString();
  const find = fieldFinder(before, text);
  if (!main.empty) {
    const [from, to] = [find(main.from, "start"), find(main.to, "end")];
    const isSame =
      from?.isSameField && to?.isSameField && text.slice(from.position, to.position) === before.slice(main.from, main.to);
    if (isSame) {
      const isForward = main.anchor < main.head;
      return isForward ? EditorSelection.single(from.position, to.position) : EditorSelection.single(to.position, from.position);
    }
  }
  // Typing would replace a selection, so if it is not certain, only a cursor stays.
  const head = find(main.head);
  if (head) return EditorSelection.single(head.position);
  return mapSelection(EditorSelection.create([EditorSelection.cursor(main.head)]), changes);
}

const pairedBracket = Decoration.mark({ class: "cm-matchingBracket" });
const unpairedBracket = Decoration.mark({ class: "cm-nonmatchingBracket" });

/** Large texts are read in steps. Before the end is reached, a bracket can look unpaired although it is not. */
function markBrackets({ start, end, matched }: MatchResult, state: EditorState): Range<Decoration>[] {
  if (!matched && syntaxTree(state).length < state.doc.length) return [];
  const mark = matched ? pairedBracket : unpairedBracket;
  return [start, ...(end ? [end] : [])].map(({ from, to }) => mark.range(from, to));
}

/** The CodeMirror side of the view. It knows nothing about Obsidian. */
export class BibEditor {
  readonly view: EditorView;
  private readonly history = new Compartment();
  private readonly optionSlot = new Compartment();
  /** The text has been replaced since the user started to drag a part of it. */
  private staleDrag = false;
  private dragging = false;

  /** @param onChange called after every edit by the user, and not after `load` or `update` */
  constructor(
    parent: HTMLElement,
    private readonly onChange: () => void,
    private options: EditorOptions = { lineWrapping: true, lineNumbers: true },
  ) {
    this.view = new EditorView({ parent, state: this.createState("") });
  }

  /** Applies to the open file and to all files that are loaded later. */
  configure(options: EditorOptions): void {
    this.options = options;
    this.view.dispatch({
      effects: this.optionSlot.reconfigure(optionExtensions(options)),
      // Without wrapping, the cursor can be far to the right.
      scrollIntoView: this.isCursorVisible(),
    });
  }

  /** Show another file. Cursor and undo history start fresh. */
  load(content: string): void {
    this.staleDrag = true;
    this.view.setState(this.createState(content));
    this.view.scrollDOM.scrollTo?.(0, 0); // The old file could have been scrolled. jsdom has no scrollTo.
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
    const changes = state.changes(lineChanges(doc.toString(), text));
    this.staleDrag = true;
    this.view.dispatch({
      changes,
      selection: selectionAfterUpdate(state, changes, text),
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

  private isCursorVisible(): boolean {
    const { scrollDOM, state } = this.view;
    if (scrollDOM.clientHeight === 0) return false; // A tab in the background
    const cursor = this.view.coordsAtPos(state.selection.main.head);
    const window = scrollDOM.getBoundingClientRect();
    if (!cursor || cursor.bottom <= window.top || cursor.top >= window.bottom) return false;
    return cursor.right > window.left && cursor.left < window.right;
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
        this.optionSlot.of(optionExtensions(this.options)),
        foldGutter(),
        bracketMatching({ brackets: "{}", renderMatch: markBrackets }), // Parentheses in values are often unpaired: 1) 2)
        closeBrackets(),
        this.history.of(history()),
        drawSelection(),
        highlightActiveLine(),
        highlightSelectionMatches(),
        literalSearch,
        safeSelection,
        keymap.of([...closeBracketsKeymap, ...foldKeymap, ...searchKeymap, ...historyKeymap, ...defaultKeymap, indentWithTab]),
        EditorView.domEventHandlers({
          dragstart: () => {
            this.dragging = true;
            this.staleDrag = false;
          },
          dragend: () => {
            this.dragging = false;
          },
          paste: (event) => {
            // An image, for example. CodeMirror would replace the selection with nothing.
            const data = event.clipboardData;
            const ignore = !!data && !data.getData("text/plain") && !data.getData("text/uri-list");
            if (ignore) event.preventDefault();
            return ignore;
          },
          drop: (event) => {
            // CodeMirror would delete the old place of the dragged text, and read files with a delay.
            // Both could hit text that has arrived in the meantime.
            const ignore = (this.dragging && this.staleDrag) || !!event.dataTransfer?.files.length;
            if (ignore) event.preventDefault();
            return ignore;
          },
        }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && !update.transactions.some((tr) => tr.annotation(fromFile))) this.onChange();
        }),
      ],
    });
  }
}
