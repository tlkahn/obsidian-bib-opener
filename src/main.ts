import { Notice, Plugin } from "obsidian";
import { pandocCitation } from "./bib/citation";
import { EntryModal } from "./entry-modal";
import { BIB_VIEW_TYPE, BibView } from "./view";

export default class BibOpenerPlugin extends Plugin {
  onload(): void {
    this.registerView(BIB_VIEW_TYPE, (leaf) => new BibView(leaf));
    this.addBibCommand("go-to-entry", "Go to entry", (view) => {
      new EntryModal(this.app, view.getEntries(), (entry) => {
        if (!view.goToEntry(entry)) new Notice("This entry is not in the file any more.");
        view.focus();
      }).open();
    });
    this.addBibCommand("copy-citation", "Copy citation for the entry at the cursor", (view) => void copyCitation(view));
    try {
      this.registerExtensions(["bib"], BIB_VIEW_TYPE);
    } catch (error) {
      // Obsidian allows one view per extension and throws for the second one.
      console.error(error);
      new Notice(
        `${this.manifest.name}: another plugin already opens .bib files. Turn that plugin off, then turn ${this.manifest.name} off and on again.`,
        0,
      );
    }
  }

  /** Adds a command that is only available while a .bib file is active. */
  private addBibCommand(id: string, name: string, run: (view: BibView) => void): void {
    this.addCommand({
      id,
      name,
      checkCallback: (checking) => {
        const view = this.app.workspace.getActiveViewOfType(BibView);
        if (!view) return false;
        if (!checking) run(view);
        return true;
      },
    });
  }
}

async function copyCitation(view: BibView): Promise<void> {
  const entry = view.entryAtCursor();
  if (!entry) {
    new Notice("The cursor is not in an entry.");
    return;
  }
  const citation = pandocCitation(entry.key);
  try {
    await navigator.clipboard.writeText(citation);
    new Notice(`Copied ${citation}`);
  } catch (error) {
    console.error(error);
    new Notice("Could not copy the citation.");
  }
}
