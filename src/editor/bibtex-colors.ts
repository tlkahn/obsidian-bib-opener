import { syntaxTree } from "@codemirror/language";
import type { Range } from "@codemirror/state";
import { Decoration, ViewPlugin, type DecorationSet, type EditorView, type ViewUpdate } from "@codemirror/view";

/** From the token names of bibtex-language.ts to the classes in theme.ts. */
const marks = new Map(
  Object.entries({
    comment: "bib-comment",
    keyword: "bib-type",
    labelName: "bib-key",
    propertyName: "bib-field",
    string: "bib-string",
    number: "bib-value",
    variableName: "bib-value",
    punctuation: "bib-punctuation",
  }).map(([token, className]) => [token, Decoration.mark({ class: className })]),
);

/*
 * The usual way is a HighlightStyle. That does nothing in Obsidian, because it ships a fork of
 * @codemirror/language whose stream parser does not set highlight tags. Node names are the same in both.
 */
export const bibtexColors = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = decorate(view);
    }

    update(update: ViewUpdate): void {
      if (update.docChanged || update.viewportChanged || syntaxTree(update.startState) !== syntaxTree(update.state)) {
        this.decorations = decorate(update.view);
      }
    }
  },
  { decorations: (plugin) => plugin.decorations },
);

function decorate(view: EditorView): DecorationSet {
  const found: Range<Decoration>[] = [];
  for (const { from, to } of view.visibleRanges) {
    syntaxTree(view.state).iterate({
      from,
      to,
      enter: (node) => {
        const mark = marks.get(node.name);
        if (mark && node.from < node.to) found.push(mark.range(node.from, node.to));
      },
    });
  }
  return Decoration.set(found, true);
}
