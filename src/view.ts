import { Notice, Scope, TextFileView, type WorkspaceLeaf } from "obsidian";
import { readEntries, type BibEntry } from "./bib/entries";
import { BibEditor } from "./editor/bib-editor";

export const BIB_VIEW_TYPE = "bib-opener";

/**
 * Connects BibEditor to Obsidian. Saving, merging external changes and flushing on close
 * are all done by TextFileView.
 */
export class BibView extends TextFileView {
  private readonly editor: BibEditor;

  constructor(leaf: WorkspaceLeaf) {
    super(leaf);
    this.contentEl.addClass("bib-opener-view");
    this.editor = new BibEditor(this.contentEl, () => this.requestSave());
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

  getEntries(): BibEntry[] {
    return readEntries(this.editor.text);
  }

  entryAtCursor(): BibEntry | undefined {
    const line = this.editor.cursorLine;
    return this.getEntries().find(({ firstLine, lastLine }) => firstLine <= line && line <= lastLine);
  }

  goToEntry(entry: BibEntry): void {
    this.editor.goToLine(entry.firstLine);
    this.editor.focus();
  }

  setEphemeralState(state: unknown): void {
    super.setEphemeralState(state);
    const { line, focus, subpath } = (state ?? {}) as { line?: unknown; focus?: unknown; subpath?: unknown };
    if (typeof line === "number") this.editor.goToLine(line);
    // The part after "#" in a link: [[refs.bib#key]]
    if (typeof subpath === "string" && subpath.length > 1) this.followLink(subpath.replace(/^#/, ""));
    if (focus) this.editor.focus();
  }

  private followLink(key: string): void {
    const entry = this.getEntries().find((e) => e.key === key);
    if (entry) this.editor.goToLine(entry.firstLine);
    else new Notice(`There is no entry "${key}" in this file.`);
  }

  async onClose(): Promise<void> {
    this.editor.destroy();
    await super.onClose();
  }
}
