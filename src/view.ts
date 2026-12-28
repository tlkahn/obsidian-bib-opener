import { Notice, Scope, TextFileView, type WorkspaceLeaf } from "obsidian";
import { readEntries, type BibEntry } from "./bib/entries";
import { BibEditor, type EditorOptions } from "./editor/bib-editor";

export const BIB_VIEW_TYPE = "bib-opener";

/**
 * Connects BibEditor to Obsidian. Saving, merging external changes and flushing on close
 * are all done by TextFileView.
 */
export class BibView extends TextFileView {
  private readonly editor: BibEditor;

  constructor(leaf: WorkspaceLeaf, options?: EditorOptions) {
    super(leaf);
    this.contentEl.addClass("bib-opener-view");
    this.editor = new BibEditor(this.contentEl, () => this.requestSave(), options);
    // Obsidian swallows Mod+F for its own search command, even in views where that does nothing.
    this.scope = new Scope(this.app.scope);
    this.scope.register(["Mod"], "f", () => {
      this.editor.openSearch();
      return false;
    });
  }

  getViewType(): string {
    return BIB_VIEW_TYPE;
  }

  getDisplayText(): string {
    return this.file?.basename ?? "BibTeX";
  }

  getIcon(): string {
    return "library";
  }

  getViewData(): string {
    return this.editor.getText();
  }

  setViewData(data: string, clear: boolean): void {
    if (clear) this.editor.load(data);
    else this.editor.update(data);
  }

  clear(): void {
    this.editor.load("");
  }

  configure(options: EditorOptions): void {
    this.editor.configure(options);
  }

  getEntries(): BibEntry[] {
    return readEntries(this.editor.text);
  }

  entryAtCursor(): BibEntry | undefined {
    const line = this.editor.cursorLine;
    return this.getEntries().find(({ firstLine, lastLine }) => firstLine <= line && line <= lastLine);
  }

  /**
   * The entry may come from an older state of the file, so it is looked up again.
   * @returns false if it is not there any more
   */
  goToEntry({ key, occurrence }: Pick<BibEntry, "key" | "occurrence">): boolean {
    const entry = this.getEntries().find((e) => e.key === key && e.occurrence === occurrence);
    if (entry) this.editor.goToLine(entry.firstLine);
    return entry !== undefined;
  }

  setEphemeralState(state: unknown): void {
    super.setEphemeralState(state);
    const { line, focus, subpath } = (state ?? {}) as { line?: unknown; focus?: unknown; subpath?: unknown };
    if (typeof line === "number") this.editor.goToLine(line);
    // The part after "#" in a link: [[refs.bib#key]]
    if (typeof subpath === "string" && subpath.length > 1) {
      const key = subpath.replace(/^#/, "");
      if (!this.goToEntry({ key, occurrence: 0 })) new Notice(`There is no entry "${key}" in this file.`);
    }
    if (focus) this.editor.focus();
  }

  focus(): void {
    this.editor.focus();
  }

  async onClose(): Promise<void> {
    this.editor.destroy();
    await super.onClose();
  }
}
