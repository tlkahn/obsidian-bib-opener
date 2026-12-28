import type { App, PluginManifest, WorkspaceLeaf } from "obsidian";
import { beforeEach, describe, expect, it, vi } from "vitest";
import BibOpenerPlugin from "../src/main";
import { readSettings } from "../src/settings";
import { BibView } from "../src/view";
import { notices, Setting, type Plugin } from "./obsidian-mock";

describe("readSettings", () => {
  it("uses the defaults for a new installation", () => {
    expect(readSettings(null)).toEqual({ lineWrapping: true, lineNumbers: true });
  });

  it("reads saved values", () => {
    expect(readSettings({ lineWrapping: false, lineNumbers: true })).toEqual({ lineWrapping: false, lineNumbers: true });
  });

  it.each(["text", 3, [], { lineWrapping: "no", lineNumbers: null }])("falls back to the defaults for %j", (data) => {
    expect(readSettings(data)).toEqual({ lineWrapping: true, lineNumbers: true });
  });
});

describe("plugin settings", () => {
  let plugin: BibOpenerPlugin;
  let mock: Plugin;
  let create: () => BibView;
  const leaves: { view: unknown }[] = [];
  const hasNumbers = (view: BibView) => view.contentEl.querySelector(".cm-lineNumbers") !== null;

  beforeEach(() => {
    Setting.toggles.clear();
    notices.length = 0;
    const app = { workspace: { getActiveViewOfType: () => null, getLeavesOfType: () => leaves } };
    plugin = new BibOpenerPlugin(app as unknown as App, { name: "Bib Opener" } as PluginManifest);
    mock = plugin as unknown as Plugin;
    vi.spyOn(plugin, "registerView").mockImplementation((_type, creator) => {
      create = () => creator({} as WorkspaceLeaf) as BibView;
    });
    // A tab that Obsidian has not loaded yet has another kind of view.
    leaves.splice(0, leaves.length, { view: {} });
  });

  it("apply to new and open views and are saved", async () => {
    await plugin.onload();
    const view = create();
    leaves.push({ view });
    mock.settingTabs[0]!.display();
    const toggle = Setting.toggles.get("Line numbers")!;
    expect(toggle.value).toBe(true);
    await toggle.change(false);
    expect(hasNumbers(view)).toBe(false);
    expect(hasNumbers(create())).toBe(false);
    expect(mock.data).toEqual({ lineWrapping: true, lineNumbers: false });
  });

  it("reach views that were restored before the settings were read", async () => {
    mock.data = { lineNumbers: false };
    const loading = plugin.onload();
    const view = create();
    leaves.push({ view });
    await loading;
    expect(hasNumbers(view)).toBe(false);
  });

  it("follow a change that sync brings in", async () => {
    await plugin.onload();
    const view = create();
    leaves.push({ view });
    mock.data = { lineWrapping: true, lineNumbers: false };
    await plugin.onExternalSettingsChange();
    expect(hasNumbers(view)).toBe(false);
  });

  it("are drawn again after a reload, but only while the tab is open", async () => {
    await plugin.onload();
    const tab = mock.settingTabs[0]!;
    const value = () => Setting.toggles.get("Line numbers")?.value;
    await plugin.onExternalSettingsChange();
    expect(value()).toBeUndefined();
    tab.display();
    mock.data = { lineWrapping: true, lineNumbers: false };
    await plugin.onExternalSettingsChange();
    expect(value()).toBe(false);
    tab.hide();
    mock.data = { lineWrapping: true, lineNumbers: true };
    await plugin.onExternalSettingsChange();
    expect(value()).toBe(false);
  });

  it("say so if they cannot be saved", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await plugin.onload();
    vi.spyOn(plugin, "saveData").mockRejectedValue(new Error("ENOSPC"));
    mock.settingTabs[0]!.display();
    await Setting.toggles.get("Line numbers")!.change(false);
    expect(hasNumbers(create())).toBe(false);
    expect(notices).toEqual(["Could not save the settings. The change lasts until Obsidian restarts."]);
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it("are not undone by a reload that started earlier", async () => {
    await plugin.onload();
    let finish = (_data: unknown) => {};
    vi.spyOn(plugin, "loadData").mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const reload = plugin.onExternalSettingsChange();
    mock.settingTabs[0]!.display();
    await Setting.toggles.get("Line numbers")!.change(false);
    finish({ lineWrapping: false, lineNumbers: true });
    await reload;
    expect(hasNumbers(create())).toBe(false);
    expect(mock.data).toEqual({ lineWrapping: true, lineNumbers: false });
  });

  it("do not stop the plugin if they cannot be read", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(plugin, "loadData").mockRejectedValue(new SyntaxError("bad JSON"));
    await expect(plugin.onload()).resolves.toBeUndefined();
    expect(hasNumbers(create())).toBe(true);
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});
