import { FuzzySuggestModal, type App, type FuzzyMatch } from "obsidian";
import type { BibEntry } from "./bib/entries";

export class EntryModal extends FuzzySuggestModal<BibEntry> {
  constructor(
    app: App,
    private readonly entries: BibEntry[],
    private readonly onChoose: (entry: BibEntry) => void,
  ) {
    super(app);
    this.setPlaceholder("Search by key, author, year or title");
  }

  getItems(): BibEntry[] {
    return this.entries;
  }

  getItemText({ key, author, year, title }: BibEntry): string {
    return [key, author, year, title].filter(Boolean).join(" ");
  }

  renderSuggestion({ item }: FuzzyMatch<BibEntry>, el: HTMLElement): void {
    const { key, type, author, year, title } = item;
    el.addClass("bib-opener-suggestion");
    el.createDiv({ text: title || key });
    el.createDiv({ cls: "bib-opener-suggestion-note", text: [key, author, year, type].filter(Boolean).join(" · ") });
  }

  onChooseItem(entry: BibEntry): void {
    this.onChoose(entry);
  }
}
