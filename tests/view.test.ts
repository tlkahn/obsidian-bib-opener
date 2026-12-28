import type { WorkspaceLeaf } from "obsidian";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EditorView } from "@codemirror/view";
import { BibView } from "../src/view";
import { notices, type Scope } from "./obsidian-mock";

let view: BibView;
beforeEach(() => {
  view = new BibView({} as WorkspaceLeaf);
  document.body.append(view.contentEl);
});

function cm(): EditorView {
  const found = EditorView.findFromDOM(view.contentEl);
  if (!found) throw new Error("no editor in the view");
  return found;
}

describe("BibView", () => {
  it("shows the file and returns it unchanged", () => {
    view.setViewData("@book{a,\r\n}\r\n", true);
    expect(cm().state.doc.line(1).text).toBe("@book{a,");
    expect(view.getViewData()).toBe("@book{a,\r\n}\r\n");
  });

  it("requests a save after a user edit only", () => {
    view.requestSave = vi.fn();
    view.setViewData("a", true);
    view.setViewData("ab", false);
    expect(view.requestSave).not.toHaveBeenCalled();
    cm().dispatch({ changes: { from: 0, insert: "x" } });
    expect(view.requestSave).toHaveBeenCalledTimes(1);
  });

  it("keeps the cursor when the same file changes, and resets it for another file", () => {
    view.setViewData("abc", true);
    cm().dispatch({ selection: { anchor: 3 } });
    view.setViewData("Xabc", false);
    expect(cm().state.selection.main.head).toBe(4);
    view.setViewData("other", true);
    expect(cm().state.selection.main.head).toBe(0);
  });

  it("empties the editor on clear", () => {
    view.setViewData("abc", true);
    view.clear();
    expect(view.getViewData()).toBe("");
  });

  it("goes to the line and takes the focus from ephemeral state", () => {
    view.setViewData("a\nb\n", true);
    view.setEphemeralState({ line: 1 });
    expect(cm().state.selection.main.head).toBe(2);
    view.setEphemeralState({ focus: true });
    expect(cm().hasFocus).toBe(true);
    view.setEphemeralState({});
    view.setEphemeralState(undefined);
    expect(cm().state.selection.main.head).toBe(2);
  });

  // Obsidian swallows Mod+F for its own search command, which does nothing in this view.
  it("opens the search panel with Mod+F through its own scope", () => {
    const scope = view.scope as unknown as Scope | null;
    expect(scope?.parent).toBe(view.app.scope);
    const handled = scope?.keys.get("Mod+f")?.(new KeyboardEvent("keydown"));
    expect(handled).toBe(false);
    expect(view.contentEl.querySelector(".cm-search")).not.toBeNull();
  });
});

describe("entries in the view", () => {
  const text = "@misc{a,\n title={A}\n}\n\n@misc{b:1,\n}\n@misc{a,\n}\n";
  const cursorLine = () => cm().state.doc.lineAt(cm().state.selection.main.head).number;

  beforeEach(() => {
    notices.length = 0;
    view.setViewData(text, true);
  });

  it("finds the entry at the cursor", () => {
    view.setEphemeralState({ line: 1 });
    expect(view.entryAtCursor()?.key).toBe("a");
    view.setEphemeralState({ line: 3 });
    expect(view.entryAtCursor()).toBeUndefined();
    view.setEphemeralState({ line: 5 });
    expect(view.entryAtCursor()?.key).toBe("b:1");
  });

  it("goes to the entry of a link, and to the first one of duplicates", () => {
    view.setEphemeralState({ subpath: "#b:1" });
    expect(cursorLine()).toBe(5);
    view.setEphemeralState({ subpath: "#a" });
    expect(cursorLine()).toBe(1);
    expect(notices).toEqual([]);
  });

  it("explains a link to an unknown entry and stays where it is", () => {
    view.setEphemeralState({ line: 4 });
    view.setEphemeralState({ subpath: "#nope" });
    expect(cursorLine()).toBe(5);
    expect(notices).toEqual(['There is no entry "nope" in this file.']);
  });

  it("ignores an empty link part", () => {
    view.setEphemeralState({ subpath: "#" });
    view.setEphemeralState({ subpath: "" });
    expect(notices).toEqual([]);
  });
});
