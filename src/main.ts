import { Notice, Plugin } from "obsidian";
import { BIB_VIEW_TYPE, BibView } from "./view";

export default class BibOpenerPlugin extends Plugin {
  onload(): void {
    this.registerView(BIB_VIEW_TYPE, (leaf) => new BibView(leaf));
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
}
