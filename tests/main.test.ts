import type { App, PluginManifest, WorkspaceLeaf } from "obsidian";
import { beforeEach, describe, expect, it, vi } from "vitest";
import BibOpenerPlugin from "../src/main";
import type { BibEntry } from "../src/bib/entries";
import { BIB_VIEW_TYPE, BibView } from "../src/view";
import { FuzzySuggestModal, notices, type Command } from "./obsidian-mock";

let plugin: BibOpenerPlugin;
let active: BibView | null;
beforeEach(() => {
  notices.length = 0;
  FuzzySuggestModal.opened.length = 0;
  active = null;
  plugin = new BibOpenerPlugin({ workspace: { getActiveViewOfType: () => active } } as unknown as App, { name: "Bib Opener" } as PluginManifest);
});

describe("BibOpenerPlugin", () => {
  it("registers the view for .bib files", () => {
    const registerView = vi.spyOn(plugin, "registerView");
    const registerExtensions = vi.spyOn(plugin, "registerExtensions");
    void plugin.onload();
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

describe("commands", () => {
  const command = (id: string) => (plugin as unknown as { commands: Map<string, Command> }).commands.get(id)!;
  const writeText = vi.fn<(text: string) => Promise<void>>();

  beforeEach(() => {
    writeText.mockReset().mockResolvedValue();
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    void plugin.onload();
  });

  function openBib(text: string, line = 0) {
    active = new BibView({} as WorkspaceLeaf);
    active.setViewData(text, true);
    active.setEphemeralState({ line });
  }

  it("are only offered in a .bib view", () => {
    for (const id of ["go-to-entry", "copy-citation"]) expect(command(id).checkCallback(true)).toBe(false);
    openBib("@misc{k,\n}");
    for (const id of ["go-to-entry", "copy-citation"]) expect(command(id).checkCallback(true)).toBe(true);
    expect(FuzzySuggestModal.opened).toHaveLength(0);
    expect(writeText).not.toHaveBeenCalled();
  });

  it("go to entry lists the entries and jumps to the chosen one", () => {
    openBib("@misc{a,\n}\n@book{b, title = {T}, author = {A}, year = 2020}");
    command("go-to-entry").checkCallback(false);
    const modal = FuzzySuggestModal.opened[0] as unknown as {
      getItems(): BibEntry[];
      getItemText(entry: BibEntry): string;
      onChooseItem(entry: BibEntry): void;
    };
    const entries = modal.getItems();
    expect(entries.map((e) => modal.getItemText(e))).toEqual(["a", "b A 2020 T"]);
    modal.onChooseItem(entries[1]!);
    expect(active?.entryAtCursor()?.key).toBe("b");
  });

  describe("when the file changes while the picker is open", () => {
    function choose(index: number, change: string) {
      openBib("@misc{a,}\n@misc{b,}\n@misc{b,}");
      command("go-to-entry").checkCallback(false);
      const modal = FuzzySuggestModal.opened[0] as unknown as { getItems(): BibEntry[]; onChooseItem(e: BibEntry): void };
      const entry = modal.getItems()[index]!;
      active!.setViewData(change, false);
      active!.setEphemeralState({ line: 0 });
      modal.onChooseItem(entry);
      return active!.entryAtCursor();
    }

    it("goes to the chosen entry at its new place", () => {
      const changed = "@misc{x,}\n@misc{a,}\n@misc{b,}\n@misc{b,}";
      expect(choose(1, changed)).toMatchObject({ key: "b", firstLine: 2 });
    });

    it("goes to the same one of several with the same key", () => {
      const changed = "@misc{x,}\n@misc{a,}\n@misc{b,}\n@misc{b,}";
      expect(choose(2, changed)).toMatchObject({ key: "b", firstLine: 3 });
    });

    it("does not go to another one with the same key", () => {
      expect(choose(2, "@misc{x,}\n@misc{a,}\n@misc{b,}")).toMatchObject({ key: "x" });
      expect(notices).toEqual(["This entry is not in the file any more."]);
    });

    it("explains that the entry is gone", () => {
      expect(choose(0, "@misc{x,}\n@misc{b,}")).toMatchObject({ key: "x" });
      expect(notices).toEqual(["This entry is not in the file any more."]);
    });
  });

  it("copy citation writes pandoc syntax", async () => {
    openBib("@misc{a::b,\n}");
    command("copy-citation").checkCallback(false);
    await vi.waitFor(() => expect(notices).toEqual(["Copied [@{a::b}]"]));
    expect(writeText).toHaveBeenCalledWith("[@{a::b}]");
  });

  it("copy citation explains when there is nothing to copy or copying fails", async () => {
    openBib("text");
    command("copy-citation").checkCallback(false);
    expect(notices).toEqual(["The cursor is not in an entry."]);
    writeText.mockRejectedValue(new Error("denied"));
    openBib("@misc{k}");
    command("copy-citation").checkCallback(false);
    await vi.waitFor(() => expect(notices).toContain("Could not copy the citation."));
  });
});
