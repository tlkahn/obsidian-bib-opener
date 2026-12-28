import { PluginSettingTab, Setting, type App, type Plugin } from "obsidian";
import type { EditorOptions } from "./editor/bib-editor";

export type BibSettings = EditorOptions;

export const DEFAULT_SETTINGS: Readonly<BibSettings> = { lineWrapping: true, lineNumbers: true };

/** @param data the content of data.json, which can be missing, old or damaged */
export function readSettings(data: unknown): BibSettings {
  const saved = (data ?? {}) as Partial<Record<keyof BibSettings, unknown>>;
  const read = (key: keyof BibSettings) => {
    const value = saved[key];
    return typeof value === "boolean" ? value : DEFAULT_SETTINGS[key];
  };
  return { lineWrapping: read("lineWrapping"), lineNumbers: read("lineNumbers") };
}

export class BibSettingTab extends PluginSettingTab {
  private isOpen = false;

  constructor(
    app: App,
    plugin: Plugin,
    private readonly read: () => BibSettings,
    private readonly change: (settings: BibSettings) => Promise<void>,
  ) {
    super(app, plugin);
  }

  /** Shows the current values if the tab is open. */
  refresh(): void {
    if (this.isOpen) this.display();
  }

  hide(): void {
    this.isOpen = false;
    super.hide();
  }

  display(): void {
    this.isOpen = true;
    this.containerEl.empty();
    this.addSwitch("lineWrapping", "Wrap long lines", "Turn this off to scroll sideways instead.");
    this.addSwitch("lineNumbers", "Line numbers", "Show line numbers next to the text.");
  }

  private addSwitch(key: keyof BibSettings, name: string, description: string): void {
    new Setting(this.containerEl)
      .setName(name)
      .setDesc(description)
      .addToggle((toggle) =>
        toggle.setValue(this.read()[key]).onChange((value) => this.change({ ...this.read(), [key]: value })),
      );
  }
}
