import type { App, PluginManifest } from "obsidian";
import { beforeEach, describe, expect, it, vi } from "vitest";
import BibOpenerPlugin from "../src/main";
import { BIB_VIEW_TYPE } from "../src/view";
import { notices } from "./obsidian-mock";

let plugin: BibOpenerPlugin;
beforeEach(() => {
  notices.length = 0;
  plugin = new BibOpenerPlugin({} as App, { name: "Bib Opener" } as PluginManifest);
});

describe("BibOpenerPlugin", () => {
  it("registers the view for .bib files", () => {
    const registerView = vi.spyOn(plugin, "registerView");
    const registerExtensions = vi.spyOn(plugin, "registerExtensions");
    plugin.onload();
    expect(registerView).toHaveBeenCalledWith(BIB_VIEW_TYPE, expect.any(Function));
    expect(registerExtensions).toHaveBeenCalledWith(["bib"], BIB_VIEW_TYPE);
    expect(notices).toEqual([]);
  });

  it("explains a clash with another plugin instead of failing", () => {
    vi.spyOn(plugin, "registerExtensions").mockImplementation(() => {
      throw new Error('Attempting to register an existing file extension "bib"');
    });
    expect(() => plugin.onload()).not.toThrow();
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatch(/another plugin.*\.bib/i);
  });
});
