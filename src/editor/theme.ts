import { EditorView } from "@codemirror/view";

/** Replaces CodeMirror's fixed light and dark colours with Obsidian's CSS variables. */
export const obsidianTheme = EditorView.theme({
  "&": {
    height: "100%",
    color: "var(--text-normal)",
    backgroundColor: "var(--background-primary)",
    fontSize: "var(--font-text-size)",
  },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { fontFamily: "var(--font-monospace)", lineHeight: "var(--line-height-normal)" },
  ".cm-content": { caretColor: "var(--caret-color)" },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--caret-color)" },
  "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground": {
    backgroundColor: "var(--text-selection)",
  },
  ".cm-activeLine": { backgroundColor: "var(--background-modifier-hover)" },
  // Without line wrapping, long lines scroll under the gutter.
  ".cm-gutters": { backgroundColor: "var(--background-primary)", border: "none", color: "var(--text-faint)" },
  "&.cm-focused .cm-matchingBracket": { backgroundColor: "var(--background-modifier-active-hover)" },
  "&.cm-focused .cm-nonmatchingBracket": { color: "var(--text-error)", backgroundColor: "transparent" },
  ".cm-foldPlaceholder": { color: "var(--text-faint)", backgroundColor: "transparent", border: "none" },
  ".cm-searchMatch": { backgroundColor: "var(--text-highlight-bg)" },
  ".cm-searchMatch-selected": { outline: "1px solid var(--text-accent)" },
  ".cm-selectionMatch": { backgroundColor: "var(--background-modifier-hover)" },
  ".cm-panels": { color: "var(--text-normal)", backgroundColor: "var(--background-secondary)" },
  ".cm-panels.cm-panels-top": { borderBottom: "1px solid var(--background-modifier-border)" },
  ".cm-panel.cm-search": {
    fontFamily: "var(--font-interface)",
    "& label": { display: "inline-flex", alignItems: "center", gap: "var(--size-2-1)" },
    "& [name=close]": { color: "var(--text-muted)", boxShadow: "none" },
  },
  ".cm-textfield": {
    color: "var(--text-normal)",
    backgroundColor: "var(--background-modifier-form-field)",
    border: "1px solid var(--background-modifier-border)",
  },
  ".cm-button": {
    color: "var(--text-normal)",
    backgroundColor: "var(--interactive-normal)",
    backgroundImage: "none",
    border: "none",
    borderRadius: "var(--button-radius)",
  },
  ".bib-comment": { color: "var(--code-comment)" },
  ".bib-type": { color: "var(--code-keyword)" },
  ".bib-key": { color: "var(--code-function)" },
  ".bib-field": { color: "var(--code-property)" },
  ".bib-string": { color: "var(--code-string)" },
  ".bib-value": { color: "var(--code-value)" },
  ".bib-punctuation": { color: "var(--code-punctuation)" },
});
