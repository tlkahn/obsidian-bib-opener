import { cursorLineEnd, deleteCharBackward, deleteCharForward, isolateHistory, redo, undo } from "@codemirror/commands";
import { foldAll, foldCode, foldedRanges, foldEffect, syntaxTree } from "@codemirror/language";
import { selectNextOccurrence } from "@codemirror/search";
import { EditorSelection } from "@codemirror/state";
import { EditorView, runScopeHandlers } from "@codemirror/view";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BibEditor } from "../src/editor/bib-editor";
import { readLineBreaks } from "../src/editor/line-breaks";

const onChange = vi.fn();
let editor: BibEditor;

beforeEach(() => {
  onChange.mockClear();
  editor = new BibEditor(document.body, onChange);
});
afterEach(() => editor.destroy());

/** Replace a range the way typing or pasting does. */
function type(from: number, insert: string, to = from) {
  editor.view.dispatch({ changes: { from, to, insert: editor.view.state.toText(insert) }, userEvent: "input" });
}

describe("lossless text", () => {
  it.each(["", "a", "a\nb\n", "a\r\nb\r\n", "a\r\nb\nc\r\n", "a\rb\r", "\n\n", "\r\n", "a\u2028b\n", "\ttab  \n"])(
    "returns %j unchanged after load",
    (text) => {
      editor.load(text);
      expect(editor.getText()).toBe(text);
    },
  );

  it("saves CRLF for new lines in a CRLF file", () => {
    editor.load("a\r\nb\r\n");
    type(1, "\nx\ny");
    expect(editor.getText()).toBe("a\r\nx\r\ny\r\nb\r\n");
    expect(editor.view.state.doc.lines).toBe(5);
  });

  it("does not bring CR into an LF file when CRLF text is pasted", () => {
    editor.load("a\n");
    type(1, "\r\nb");
    expect(editor.getText()).toBe("a\nb\n");
  });

  it("changes only the edited place in a mixed file", () => {
    editor.load("a\r\nb\nc\rd\r\n");
    type(editor.view.state.doc.toString().indexOf("b"), "X");
    expect(editor.getText()).toBe("a\r\nXb\nc\rd\r\n");
  });
});

describe("change reporting", () => {
  it("reports a user edit", () => {
    editor.load("a\n");
    type(0, "x");
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("does not report load, update or cursor moves", () => {
    editor.load("a\n");
    editor.update("b\n");
    editor.view.dispatch({ selection: { anchor: 1 } });
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("history", () => {
  it("undoes and redoes a user edit", () => {
    editor.load("a\n");
    type(0, "x");
    undo(editor.view);
    expect(editor.getText()).toBe("a\n");
    redo(editor.view);
    expect(editor.getText()).toBe("xa\n");
  });

  it("cannot undo into the previously loaded file", () => {
    editor.load("first\n");
    type(0, "x");
    editor.load("second\n");
    undo(editor.view);
    expect(editor.getText()).toBe("second\n");
  });
});

describe("update", () => {
  it("keeps the cursor next to the same text", () => {
    editor.load("one\ntwo\n");
    editor.view.dispatch({ selection: { anchor: 5 } });
    editor.update("zero\none\ntwo\n");
    expect(editor.view.state.selection.main.head).toBe(10);
  });

  it.each([
    ["lf to crlf", "a\nb\n", "a\r\nb\r\n"],
    ["crlf to lf", "a\r\nb\r\n", "a\nb\n"],
    ["lf to mixed", "a\nb\n", "a\r\nb\nc\n"],
    ["mixed to crlf", "a\r\nb\n", "a\r\nb\r\n"],
    ["within crlf", "a\r\nb\r\n", "a\r\nX\r\nb\r\n"],
    ["within mixed", "a\r\nb\n", "a\r\nb\rc\n"],
  ])("is lossless from %s", (_name, before, after) => {
    editor.load(before);
    editor.update(after);
    expect(editor.getText()).toBe(after);
  });
});

describe("goToLine", () => {
  it.each([
    [0, 0],
    [1, 2],
    [99, 6],
    [-1, 0],
  ])("moves the cursor for zero-based line %i to offset %i", (line, offset) => {
    editor.load("a\nbcd\n");
    editor.goToLine(line);
    expect(editor.view.state.selection.main.head).toBe(offset);
  });
});

describe("brackets and folding", () => {
  /** Runs the input handlers, as a real key press does. */
  function press(char: string) {
    const { from, to } = editor.view.state.selection.main;
    const handlers = editor.view.state.facet(EditorView.inputHandler);
    const insert = () => editor.view.state.update({ changes: { from, to, insert: char }, selection: { anchor: from + 1 } });
    if (!handlers.some((handler) => handler(editor.view, from, to, char, insert))) editor.view.dispatch(insert());
  }

  it("closes a brace but not a quote", () => {
    editor.load("");
    press("{");
    expect(editor.getText()).toBe("{}");
    press("\\");
    press('"');
    expect(editor.getText()).toBe('{\\"}');
  });

  it("folds an entry", () => {
    editor.load("@misc{k,\n}\n");
    foldCode(editor.view);
    expect(foldedRanges(editor.view.state).size).toBe(1);
  });

  it("does not hide a new entry in a fold after an external change", () => {
    editor.load("@misc{a,\n year=2023\n}\n");
    foldCode(editor.view);
    editor.update("@misc{a,\n year=2024\n}\n@misc{b,\n year=2025\n}\n");
    foldedRanges(editor.view.state).between(0, 1e9, (from, to) => {
      expect(editor.view.state.sliceDoc(from, to)).toBe("\n year=2024\n");
    });
  });

  it("keeps a fold that an external change does not touch", () => {
    editor.load("@misc{a,\n year=2023\n}\n");
    foldCode(editor.view);
    editor.update("% new\n@misc{a,\n year=2023\n}\n@misc{b,\n}\n");
    const folds: string[] = [];
    foldedRanges(editor.view.state).between(0, 1e9, (from, to) => void folds.push(editor.view.state.sliceDoc(from, to)));
    expect(folds).toEqual(["\n year=2023\n"]);
  });

  describe("after a change of the first line of a folded block", () => {
    const text = "@comment{ disabled\n@misc{b, year=2025}\n% }\n";
    beforeEach(() => {
      editor.load(text);
      foldCode(editor.view);
      expect(foldedRanges(editor.view.state).size).toBe(1);
    });

    it("by the user, hidden entries become visible", () => {
      type(0, "%", "@comment{".length);
      expect(foldedRanges(editor.view.state).size).toBe(0);
    });

    it("by another program, hidden entries become visible", () => {
      editor.update(text.replace("@comment{", "%"));
      expect(foldedRanges(editor.view.state).size).toBe(0);
    });
  });

  it("keeps a fold when a change does not alter what it hides", () => {
    editor.load("@misc{a,\n year=1\n}\n@misc{b,\n}\n");
    foldCode(editor.view);
    type(6, "xyz");
    type(editor.view.state.doc.length, "% end");
    expect(foldedRanges(editor.view.state).size).toBe(1);
  });

  it("opens a fold when undo changes what it hides", () => {
    editor.load("@misc{a,\n year=1\n}\n");
    type(0, "%");
    undo(editor.view);
    foldCode(editor.view);
    redo(editor.view);
    expect(foldedRanges(editor.view.state).size).toBe(0);
  });

  describe("with folded entries", () => {
    const text = "@misc{a,\n title={Alpha},\n year=2024\n}\n@misc{b,\n title={Beta},\n}\n";
    const folds = () => foldedRanges(editor.view.state).size;
    const press = (key: string, modifiers: KeyboardEventInit) =>
      runScopeHandlers(editor.view, new KeyboardEvent("keydown", { key, ...modifiers }), "editor");

    const foldFirst = (view: EditorView) => view.dispatch({ effects: foldEffect.of({ from: 8, to: text.indexOf("}\n@") }) });

    it.each([foldFirst, foldAll])("the cursor moves out of the hidden text", (fold) => {
      editor.load(text);
      editor.view.dispatch({ selection: { anchor: 19 } });
      fold(editor.view);
      expect(folds()).toBeGreaterThan(0);
      expect(editor.view.state.selection.main.head).toBe("@misc{a,".length);
    });

    it("a selection that ends in hidden text becomes a cursor and never grows", () => {
      for (const [anchor, head] of [[25, 36], [36, 25], [2, 19], [19, 2]] as const) {
        editor.load(text);
        editor.view.dispatch({ selection: { anchor, head } });
        foldFirst(editor.view);
        expect(editor.view.state.selection.main).toMatchObject({ empty: true, head: Math.min(head, 8) });
      }
    });

    it("a fold opens when any of several cursors enters it", () => {
      editor.load(text);
      foldAll(editor.view);
      const second = text.indexOf("Beta");
      editor.view.dispatch({ selection: EditorSelection.create([EditorSelection.cursor(0), EditorSelection.cursor(second)]) });
      expect(folds()).toBe(1);
      foldAll(editor.view);
      const both = [EditorSelection.range(18, 23), EditorSelection.range(second, second + 4)];
      editor.view.dispatch({ selection: EditorSelection.create(both) });
      expect(folds()).toBe(0);
    });

    /** Fires a clipboard event and returns what was copied. */
    function clipboard(type: "cut" | "copy" | "paste", pasted = "") {
      const event = new Event(type, { bubbles: true, cancelable: true });
      const clipboardData = { clearData: vi.fn(), setData: vi.fn<(type: string, data: string) => void>(), getData: () => pasted };
      editor.view.contentDOM.dispatchEvent(Object.assign(event, { clipboardData }));
      return clipboardData.setData.mock.calls[0]?.[1];
    }

    it("cut and copy without a selection first open the fold", () => {
      editor.load(text);
      foldAll(editor.view);
      expect(clipboard("copy")).toBeUndefined();
      expect(folds()).toBe(1);
      expect(clipboard("copy")).toBe("@misc{a,");
      foldAll(editor.view);
      expect(clipboard("cut")).toBeUndefined();
      expect(editor.getText()).toBe(text);
      expect(clipboard("cut")).toBe("@misc{a,");
      expect(editor.getText()).toBe(text.slice(9));
      foldAll(editor.view);
      const all = editor.getText();
      editor.view.dispatch({ selection: { anchor: 0, head: all.length } });
      expect(clipboard("cut")).toBe(all);
      expect(editor.getText()).toBe("");
    });

    describe("an edit of hidden text only opens the fold", () => {
      const short = "@misc{a,\n title={Alpha},\n year=2024}\n% note\n";
      const behindFold = short.indexOf("}\n%");
      const first = (change: () => unknown) => {
        change();
        expect(editor.getText()).toBe(short);
        expect(folds()).toBe(0);
      };
      beforeEach(() => {
        editor.load(short);
        foldAll(editor.view);
        editor.view.dispatch({ selection: { anchor: behindFold } });
        expect(folds()).toBe(1);
      });

      it("Backspace behind it", () => {
        first(() => deleteCharBackward(editor.view));
        deleteCharBackward(editor.view);
        expect(editor.getText()).toContain("year=202}");
      });

      it("Delete before it", () => {
        editor.view.dispatch({ selection: { anchor: 8 } });
        first(() => deleteCharForward(editor.view));
      });

      it("pasting a copied line", () => {
        editor.view.dispatch({ selection: { anchor: short.length - 2 } });
        const line = clipboard("copy");
        expect(line).toBe("% note");
        editor.view.dispatch({ selection: { anchor: behindFold } });
        first(() => clipboard("paste", line));
      });
    });

    it("typing beside a fold, deleting all of it, replacing and undo still work", () => {
      const short = "@misc{a,\n year=2024}\n";
      const fold = () => {
        foldAll(editor.view);
        expect(folds()).toBe(1);
      };
      editor.load(short);
      fold();
      editor.view.dispatch({ changes: { from: short.length - 2, insert: "x" }, userEvent: "input.type" });
      expect(editor.getText()).toBe("@misc{a,\n year=2024x}\n");
      fold();
      undo(editor.view);
      expect(editor.getText()).toBe(short);
      fold();
      editor.view.dispatch({ changes: { from: 15, to: 19, insert: "2025" }, userEvent: "input.replace.all" });
      expect(editor.getText()).toBe("@misc{a,\n year=2025}\n");
      fold();
      editor.view.dispatch({ selection: { anchor: 0, head: short.length - 1 } });
      deleteCharBackward(editor.view);
      expect(editor.getText()).toBe("\n");
    });

    it("checks the fold of an unfinished block again when text is added below", () => {
      const start = "@comment{\n@misc{first, year=2023}\n";
      editor.load(start);
      foldAll(editor.view);
      expect(folds()).toBe(1);
      const whole = `${start}@misc{second, year=2024}\n% }\n`;
      editor.update(whole);
      foldAll(editor.view);
      expect(folds()).toBe(1);
      editor.update(`%${whole.slice(1)}`);
      expect(folds()).toBe(0);
    });

    it("opens a fold whose first line has become part of a value", () => {
      const before = '%misc(a, note="Example:\n@comment((\n")\n@misc{active, year=2024}\n% )\n';
      for (const change of [
        () => editor.view.dispatch({ changes: { from: 0, to: 1, insert: "@" } }),
        () => editor.update(`@${before.slice(1)}`),
      ]) {
        editor.load(before);
        editor.view.dispatch({ selection: { anchor: 24 } });
        foldCode(editor.view);
        expect(folds()).toBe(1);
        change();
        expect(folds()).toBe(0);
      }
    });

    it("opens a fold whose first line has become part of a comment", () => {
      const before = "%comment{\n@comment(\n}\n@misc{active, year=2024}\n% )\n";
      for (const change of [
        () => editor.view.dispatch({ changes: { from: 0, to: 1, insert: "@" } }),
        () => editor.update(`@${before.slice(1)}`),
      ]) {
        editor.load(before);
        editor.view.dispatch({ selection: { anchor: 10 } });
        foldCode(editor.view);
        expect(folds()).toBe(1);
        change();
        expect(folds()).toBe(0);
      }
    });

    it("opening folds stays fast with hundreds of cursors", () => {
      const entry = (i: number) => `@misc{k${i},\n year=2023\n}\n`;
      const many = Array.from({ length: 4000 }, (_, i) => entry(i)).join("");
      editor.load(many);
      foldAll(editor.view);
      const cursors = [...many.matchAll(/@misc\{k\d*0,/g)].map(({ index }) => EditorSelection.cursor(index));
      editor.view.dispatch({ selection: EditorSelection.create(cursors) });
      const start = performance.now();
      press("ArrowDown", { altKey: true });
      expect(performance.now() - start).toBeLessThan(300);
      expect(folds()).toBeLessThan(4000);
    });

    it("a selection around a fold stays", () => {
      editor.load(text);
      editor.view.dispatch({ selection: { anchor: 0, head: text.length } });
      foldAll(editor.view);
      expect(editor.view.state.selection.main).toMatchObject({ from: 0, to: text.length });
    });

    it.each([
      ["move down", "ArrowDown", { altKey: true }],
      ["copy down", "ArrowDown", { altKey: true, shiftKey: true }],
      ["copy up", "ArrowUp", { altKey: true, shiftKey: true }],
    ])("%s first opens the fold", (_name, key, modifiers) => {
      editor.load(text);
      foldAll(editor.view);
      press(key, modifiers);
      expect(editor.getText()).toBe(text);
      expect(folds()).toBe(1);
      press(key, modifiers);
      expect(editor.getText()).not.toBe(text);
    });

    it("moving a line across a fold first opens it", () => {
      editor.load(`% x\n${text}`);
      foldAll(editor.view);
      press("ArrowDown", { altKey: true });
      expect(editor.getText()).toBe(`% x\n${text}`);
      expect(folds()).toBe(1);
    });

    it("undo of a mass edit keeps the folds of all entries", () => {
      editor.load(Array.from({ length: 500 }, (_, i) => `@misc{k${i},\n year=2023\n}\n`).join(""));
      const found = [...editor.getText().matchAll(/2023/g)];
      const changes = found.map(({ index }) => ({ from: index, to: index + 4, insert: "2024" }));
      editor.view.dispatch({ changes, selection: { anchor: 0 }, userEvent: "input.replace.all" });
      foldAll(editor.view);
      undo(editor.view);
      expect(editor.getText()).not.toContain("2024");
      expect(folds()).toBe(500);
    });

    it("replacing in all of them stays fast", () => {
      editor.load(Array.from({ length: 800 }, (_, i) => `@misc{k${i},\n year=2023\n}\n`).join(""));
      foldAll(editor.view);
      expect(folds()).toBe(800);
      const changes = [...editor.getText().matchAll(/2023/g)].map(({ index }) => ({ from: index, to: index + 4, insert: "2024" }));
      const start = performance.now();
      editor.view.dispatch({ changes });
      expect(performance.now() - start).toBeLessThan(500);
      expect(folds()).toBe(800);
    });
  });

  it("does not take a parenthesis in a value for a wrong bracket", () => {
    editor.load("@misc{k, note = {1) Read}}");
    editor.focus();
    editor.view.dispatch({ selection: { anchor: 17 } });
    expect(editor.view.dom.querySelectorAll(".cm-nonmatchingBracket")).toHaveLength(0);
    expect(editor.view.dom.querySelectorAll(".cm-matchingBracket")).toHaveLength(2);
  });
});

describe("external changes", () => {
  const entry = (key: string, year: number) => `@book{${key},\n title={T},\n year={${year}}\n}\n`;
  const lineAtCursor = () => {
    const { doc, selection } = editor.view.state;
    return doc.lineAt(selection.main.head).number;
  };

  it("end the undo history, so that undo cannot change another entry", () => {
    editor.load(entry("a", 2023));
    const three = editor.getText().indexOf("3}");
    type(three, "4", three + 1);
    const synced = `% sync\n${entry("a", 2024)}${entry("b", 2024)}`;
    editor.update(synced);
    expect(undo(editor.view)).toBe(false);
    expect(editor.getText()).toBe(synced);
  });

  it("leave later edits undoable", () => {
    editor.load("a\n");
    editor.update("b\n");
    type(0, "x");
    undo(editor.view);
    expect(editor.getText()).toBe("b\n");
  });

  it("keep the undo history if the content is the same", () => {
    editor.load("a\r\nb\n");
    type(0, "x");
    editor.update("xa\r\nb\n");
    undo(editor.view);
    expect(editor.getText()).toBe("a\r\nb\n");
  });

  it("can follow the removal of a tail with other line breaks", () => {
    editor.load("a\nb\nlast\r\n");
    type(4, "", 9);
    editor.update("A\nb\n");
    undo(editor.view);
    expect(editor.getText()).toBe("A\nb\n");
  });

  it("keep the cursor in place when the kind of line ending changes", () => {
    editor.load("a\nXb\n");
    editor.view.dispatch({ selection: { anchor: 3 } });
    editor.update("a\nXb\nc\r\n");
    expect(editor.view.state.selection.main.head).toBe(3);
  });

  it.each([
    ["added after", entry("a", 1), entry("a", 1) + entry("b", 1), 3, 3],
    ["added before", entry("a", 1), entry("b", 1) + entry("a", 1), 3, 7],
    ["added before and after", entry("a", 1), `% x\n${entry("a", 1)}${entry("b", 1)}`, 3, 4],
    ["added between", entry("a", 1) + entry("c", 1), entry("a", 1) + entry("b", 1) + entry("c", 1), 7, 11],
    ["removed before", entry("a", 1) + entry("b", 1), entry("b", 1), 7, 3],
    ["removed after", entry("a", 1) + entry("b", 1), entry("a", 1), 3, 3],
  ])("keep the cursor in its entry when a similar one is %s", (_name, before, after, line, expected) => {
    editor.load(before);
    editor.view.dispatch({ selection: { anchor: editor.view.state.doc.line(line).to - 1 } });
    editor.update(after);
    expect(lineAtCursor()).toBe(expected);
  });
});

describe("selection", () => {
  it("stays usable when an external change replaces the selected text", () => {
    editor.load("title={abcde}");
    editor.view.dispatch({ selection: { anchor: 8, head: 11 } });
    editor.update("title={XYZ}");
    const { from, to } = editor.view.state.selection.main;
    expect(from).toBeLessThanOrEqual(to);
    expect(() => deleteCharBackward(editor.view)).not.toThrow();
  });

  it("stays usable after replace all", () => {
    editor.load("title={abcde}");
    editor.view.dispatch({ selection: { anchor: 8, head: 11 } });
    editor.view.dispatch({ changes: { from: 7, to: 12, insert: "XYZ" } });
    expect(() => deleteCharBackward(editor.view)).not.toThrow();
  });

  it("keeps only the main cursor when an external change comes in", () => {
    editor.load("foo a\nfoo b\nbar c\n");
    editor.view.dispatch({ selection: EditorSelection.create([EditorSelection.range(0, 3), EditorSelection.range(6, 9)], 0) });
    editor.update("foo a\nbar c\n");
    editor.view.dispatch(editor.view.state.replaceSelection("X"));
    expect(editor.getText()).toBe("X a\nbar c\n");
  });

  it("does not grow over an entry that an external change adds", () => {
    editor.load("@book{a,title={A}}\n");
    editor.view.dispatch({ selection: { anchor: 15, head: 16 } });
    const synced = "@book{a,title={Z}}\n@book{b,title={B}}\n";
    editor.update(synced);
    expect(editor.view.state.selection.main.empty).toBe(true);
    editor.view.dispatch(editor.view.state.replaceSelection("X"));
    expect(editor.getText()).toHaveLength(synced.length + 1);
  });

  it("keeps a selection when something is added right before or after it", () => {
    editor.load("@book{a,\ntitle={Old}\n}\n");
    editor.view.dispatch({ selection: { anchor: 9, head: 20 } });
    editor.update("@book{a,\nyear={2026},\ntitle={Old},\n}\n");
    const { from, to } = editor.view.state.selection.main;
    expect(editor.view.state.sliceDoc(from, to)).toBe("title={Old}");
  });

  it("does not follow its old text to another entry", () => {
    editor.load("@book{a,\n year={2024}\n}\n");
    editor.view.dispatch({ selection: { anchor: 16, head: 20 } });
    editor.update("@book{a,\n year={2025}\n}\n@book{b,\n year={2024}\n}\n");
    const { empty, head } = editor.view.state.selection.main;
    expect({ empty, inField: head >= 16 && head <= 20 }).toEqual({ empty: true, inField: true });
  });

  it("does not follow a renamed field or a renamed entry to another entry", () => {
    const other = "@book{b,\n title={B},\n year={2024}\n}\n";
    const renamed = ["@book{a,\n title={A},\n date={2024}\n}\n", "@book{c,\n title={A},\n year={2024}\n}\n"];
    for (const entry of renamed) {
      editor.load("@book{a,\n title={A},\n year={2024}\n}\n");
      editor.view.dispatch({ selection: { anchor: 28, head: 32 } });
      editor.update(entry + other);
      const { empty, head } = editor.view.state.selection.main;
      expect({ empty, inEntry: head < entry.length }).toEqual({ empty: true, inEntry: true });
    }
  });

  it.each([
    ["before", "@book{a,title={The Old}}", 19],
    ["behind", "@book{a,title={Old One}}", 15],
    ["on both sides of", "@book{a,title={The Old One}}", 19],
  ])("keeps a selection when text is added %s it", (_place, synced, from) => {
    for (const [anchor, head] of [[0, 3], [3, 0]] as const) {
      editor.load("@book{a,title={Old}}");
      editor.view.dispatch({ selection: { anchor: 15 + anchor, head: 15 + head } });
      editor.update(synced);
      const { main } = editor.view.state.selection;
      expect([main.anchor, main.head]).toEqual([from + anchor, from + head]);
    }
  });

  it.each([
    ["@book{a,author={John Smith}}", "John", "@book{a,author={John Brown and John Smith}}", 31],
    ["@book{a,title={中国文学史}}", "文学", "@book{a,title={新编中国文学史纲要}}", 19],
    ["@book{a,author={John Smith}}", "John", "@book{a,author={John Brown and Smith, John}}", null],
    ["@book{a,author={Smith, John and Smith, Jane}}", "Smith, Jane", "@book{a,author={Smith, Jane}}", 16],
    ["@book{a,author={Smith, John and Smith, Jane}}", "Smith, Jane", "@book{a,author={Smith, Jane and Smith, John}}", 16],
    ["@book{a,author={Ann and Bob}}", "Ann", "@book{a,author={Anna and Bob}}", null],
    ["@book{a,author={John Smith and John Brown}}", "John", "@book{a,author={John Brown and John Smith}}", null],
    ["@book{a,author={John Smith and John Brown}}", "John", "@book{a,year=1,author={John Smith and John Brown}}", 23],
  ])("keeps a selection only if it is clear which text it was: %s %s", (before, selected, after, expected) => {
    editor.load(before);
    const anchor = before.indexOf(selected);
    editor.view.dispatch({ selection: { anchor, head: anchor + selected.length } });
    editor.update(after);
    const { empty, from } = editor.view.state.selection.main;
    expect(empty ? null : from).toBe(expected);
  });

  it.each(["% note\n year={2025}\n}", "}\n% note\n"])("keeps a selected line above %j", (rest) => {
    const start = "@book{a,\n title={A},\n";
    editor.load(start + rest);
    editor.view.dispatch({ selection: { anchor: 9, head: 21 } });
    editor.update(`${start} author={B},\n${rest}`);
    const { from, to } = editor.view.state.selection.main;
    expect([from, to]).toEqual([9, 21]);
  });

  it.each([
    ["@article{a,doi={10.1234/test}}", "doi", "@article{a,DOI={https://doi.org/10.1234/test}}", 11, 14],
    ["@article{a,url=x # {y}}", "url", "@article{a,URL=x # {url y}}", 11, 14],
    ["@article{a,note={A}, % A b\n x=1}", "b", "@article{a,NOTE={b}, % A c\n x=1}", 20, 28],
    ["@book{a,title={A}}\n@book{b,title={B}}", "@book{a,title={A}}\n", "@book{b,title={B}}\n@book{a,title={A}}", 19, 37],
  ])("does not move from name to value or to another entry: %j %j", (before, selected, after, from, to) => {
    editor.load(before);
    const anchor = before.indexOf(selected);
    editor.view.dispatch({ selection: { anchor, head: anchor + selected.length } });
    editor.update(after);
    const { main } = editor.view.state.selection;
    expect(main.empty).toBe(true);
    expect(main.head).toBeGreaterThanOrEqual(from);
    expect(main.head).toBeLessThanOrEqual(to);
  });

  it.each([
    ["@book{a,month=jan # {--} # feb, % mar\n year=2024}", "mar", "@book{a,month=jan # {--} # mar, % feb\n year=2024}", 31, 37],
    ["@book{a,month=jan # {--} # feb % mar\n}", "mar", "@book{a,month=jan # {--} # mar % feb\n}", 30, 36],
  ])("does not move from a comment into a joined value: %j", (before, selected, after, from, to) => {
    editor.load(before);
    const anchor = before.indexOf(selected);
    editor.view.dispatch({ selection: { anchor, head: anchor + selected.length } });
    editor.update(after);
    const { main } = editor.view.state.selection;
    expect(main.empty).toBe(true);
    expect(main.head).toBeGreaterThanOrEqual(from);
    expect(main.head).toBeLessThanOrEqual(to);
  });

  it("keeps a selection that ends or starts where the value does", () => {
    const [before, after] = ["@book{a,year=2024 , x=1}", "@book{a,year={2024} , x=1}"];
    editor.load(before);
    editor.view.dispatch({ selection: { anchor: 8, head: 13 } });
    editor.update(after);
    expect([editor.view.state.selection.main.from, editor.view.state.selection.main.to]).toEqual([8, 13]);
    editor.load(before);
    editor.view.dispatch({ selection: { anchor: 17, head: 20 } });
    editor.update(after);
    expect([editor.view.state.selection.main.from, editor.view.state.selection.main.to]).toEqual([19, 22]);
  });

  it.each([
    ["@book{a,\n% title={Old},\nyear=2024\n}", "% title={Old},\n", "@book{a,\nauthor={Ann},\n% title={Old},\nyear=2024\n}"],
    ["@book{a,\n  % one\n  % two\n x=1\n}", "  % one\n  % two\n", "@book{a,\n y=1,\n  % one\n  % two\n x=1\n}"],
    ["@book{a}\n % one\n@book{b}\n", " % one\n", "@book{a}\n@book{c}\n % one\n@book{b}\n"],
    ["@book{a,\nx={A}, % ok\ny={B}, % ok\nz={C},\n}", "y={B}, % ok\n", "@book{a,\ny={B}, % ok\nx={A}, % ok\nz={C},\n}"],
  ])("keeps selected lines with comments whole: %j", (before, selected, after) => {
    editor.load(before);
    const anchor = before.indexOf(selected);
    editor.view.dispatch({ selection: { anchor, head: anchor + selected.length } });
    editor.update(after);
    const { from, to } = editor.view.state.selection.main;
    expect([from, to]).toEqual([after.indexOf(selected), after.indexOf(selected) + selected.length]);
  });

  it("does not split a letter from its accent", () => {
    const after = "@book{a,author={Rene\u0301 Smith}}";
    editor.load("@book{a,author={Rene Smith}}");
    editor.view.dispatch({ selection: { anchor: 20 } });
    editor.update(after);
    expect(editor.view.state.selection.main.head).toBe(21);
    editor.load("@book{a,author={Rene Smith}}");
    editor.view.dispatch({ selection: { anchor: 16, head: 20 } });
    editor.update(after);
    expect(editor.view.state.selection.main.empty).toBe(true);
    expect([16, 21]).toContain(editor.view.state.selection.main.head);
  });

  it("stays below the last entry when the entry gets a field", () => {
    editor.load("@book{a,title={Old}}\n");
    editor.view.dispatch({ selection: { anchor: 21 } });
    const synced = "@book{a,title={Old},year=2026}\n";
    editor.update(synced);
    expect(editor.view.state.selection.main.head).toBe(synced.length);
  });

  it("keeps a selection from a comment to an entry when another entry changes", () => {
    const text = "% old\n@book{a,title={A}}\n@book{b,title={B}}\n";
    editor.load(text);
    editor.view.dispatch({ selection: { anchor: 0, head: 24 } });
    editor.update(text.replace("{B}", "{C}"));
    expect(editor.view.state.selection.main).toMatchObject({ anchor: 0, head: 24 });
  });

  it("follows its entry when entries change places", () => {
    const [a, b] = ["@book{a,title={Old}}\n", "@book{b,title={Other}}\n"];
    editor.load(a + b);
    editor.view.dispatch({ selection: { anchor: 16 } });
    editor.update(b + a);
    editor.view.dispatch(editor.view.state.replaceSelection("X"));
    expect(editor.getText()).toBe(`${b}@book{a,title={OXld}}\n`);

    editor.load(a + b);
    editor.view.dispatch({ selection: { anchor: 18, head: 15 } });
    editor.update(b + a);
    expect(editor.view.state.selection.main).toMatchObject({ anchor: b.length + 18, head: b.length + 15 });
  });

  it("stays in its entry after a very large addition", () => {
    const text = "@book{a,\ntitle={Old}\n}\n";
    editor.load(text);
    editor.view.dispatch({ selection: { anchor: 17 } });
    editor.update(text + Array.from({ length: 334 }, (_, i) => `@book{b${i},\ntitle={New}\n}\n`).join(""));
    expect(editor.view.state.selection.main.head).toBe(17);
  });

  it("stays in its field when other parts of the line change", () => {
    editor.load("@book{a,title={ABC},year={2020}}");
    editor.view.dispatch({ selection: { anchor: 16 } });
    editor.update("@book{b,title={ABC},year={2021}}");
    editor.view.dispatch(editor.view.state.replaceSelection("X"));
    expect(editor.getText()).toBe("@book{b,title={AXBC},year={2021}}");
  });

  it("cannot be put inside a character by any command", () => {
    editor.load("title={\u{20000}abc}");
    editor.view.dispatch({ selection: { anchor: 8 } });
    expect(editor.view.state.selection.main.head).toBe(9);
    editor.view.dispatch({ selection: { anchor: 0, head: 8 } });
    expect(editor.view.state.selection.main.to).toBe(9);
  });

  it("never sits inside a character after an external change", () => {
    editor.load("title={\u{20000}abc}");
    editor.view.dispatch({ selection: { anchor: 10 } });
    editor.update("title={\u{20001}xyz}");
    editor.view.dispatch(editor.view.state.replaceSelection("X"));
    expect(editor.getText()).toContain("\u{20001}");
  });

  it("moves several lines down if the last line only touches the selection", () => {
    editor.load("% a\nx\n% b\ny");
    editor.view.dispatch({ selection: EditorSelection.create([EditorSelection.range(0, 4), EditorSelection.range(6, 10)]) });
    runScopeHandlers(editor.view, new KeyboardEvent("keydown", { key: "ArrowDown", altKey: true }), "editor");
    expect(editor.getText()).toBe("x\n% a\ny\n% b");
  });

  it.each([
    ["ArrowUp", 6, 9],
    ["ArrowDown", 0, 3],
  ])("with several ranges at the edge does not break Alt+%s", (key, anchor, head) => {
    editor.load("foo\nb\nfoo");
    editor.view.dispatch({ selection: { anchor, head } });
    selectNextOccurrence(editor.view);
    expect(editor.view.state.selection.ranges).toHaveLength(2);
    const event = new KeyboardEvent("keydown", { key, altKey: true });
    expect(() => runScopeHandlers(editor.view, event, "editor")).not.toThrow();
    expect(editor.getText()).toBe("foo\nb\nfoo");
  });

  it("keeps its direction and text otherwise", () => {
    editor.load("one\ntwo\n");
    editor.view.dispatch({ selection: { anchor: 7, head: 4 } });
    editor.update("zero\none\ntwo\n");
    const { anchor, head } = editor.view.state.selection.main;
    expect([anchor, head]).toEqual([12, 9]);
  });
});

it("ignores pasted files, but not pasted text", () => {
  const paste = (text: string) => {
    const event = new Event("paste", { bubbles: true, cancelable: true });
    const clipboardData = { types: text ? ["text/plain"] : ["Files"], getData: (type: string) => (type === "text/plain" ? text : "") };
    editor.view.contentDOM.dispatchEvent(Object.assign(event, { clipboardData }));
  };
  editor.load("title={Old}");
  editor.view.dispatch({ selection: { anchor: 7, head: 10 } });
  paste("");
  expect(editor.getText()).toBe("title={Old}");
  paste("New");
  expect(editor.getText()).toBe("title={New}");
});

it("does not mark a bracket as unpaired before the whole text has been read", () => {
  const marks = () => [...document.querySelectorAll(".cm-nonmatchingBracket, .cm-matchingBracket")].map((mark) => mark.className);
  const long = `@misc{k,\n abstract={${"a".repeat(3500)}}\n}\n`;
  editor.load(long);
  expect(syntaxTree(editor.view.state).length).toBeLessThan(long.length);
  editor.view.dispatch({ selection: { anchor: 6 } });
  expect(marks()).toEqual([]);
  editor.load("@misc{k,\n x={a}\n");
  editor.view.dispatch({ selection: { anchor: 6 } });
  expect(marks()).toEqual(["cm-nonmatchingBracket"]);
  editor.load("@misc{k}\n");
  editor.view.dispatch({ selection: { anchor: 6 } });
  expect(marks()).toEqual(["cm-matchingBracket", "cm-matchingBracket"]);
});

it("closes a brace that is typed before a comma", () => {
  editor.load("@misc{k, title=, year=2024}");
  editor.view.dispatch({ selection: { anchor: 15 } });
  const handled = editor.view.state.facet(EditorView.inputHandler).some((handle) => handle(editor.view, 15, 15, "{", () => null!));
  expect(handled).toBe(true);
  expect(editor.getText()).toBe("@misc{k, title={}, year=2024}");
  expect(editor.view.state.selection.main.head).toBe(16);
});

describe("drag and drop", () => {
  function fire(type: string, data: { text?: string; files?: File[] }) {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true });
    const dataTransfer = { files: data.files ?? [], getData: () => data.text ?? "", setData: () => {}, clearData: () => {} };
    Object.defineProperty(event, "dataTransfer", { value: dataTransfer });
    editor.view.contentDOM.dispatchEvent(event);
    return event;
  }
  beforeEach(() => {
    editor.load("title={ABC}");
    editor.view.dispatch({ selection: { anchor: 7, head: 10 } });
    vi.spyOn(editor.view, "posAtCoords").mockReturnValue(0);
  });

  it("moves text", () => {
    fire("dragstart", {});
    fire("drop", { text: "ABC" });
    expect(editor.getText()).toBe("ABCtitle={}");
  });

  it.each(["update", "load"] as const)("does nothing if the text was replaced by %s during the drag", (method) => {
    fire("dragstart", {});
    editor[method]("title={XYZ}");
    expect(fire("drop", { text: "ABC" }).defaultPrevented).toBe(true);
    expect(editor.getText()).toBe("title={XYZ}");
    fire("dragend", {});
    fire("drop", { text: "new " });
    expect(editor.getText()).toBe("new title={XYZ}");
  });

  it("ignores files", async () => {
    fire("drop", { files: [new File(["dropped"], "a.txt")] });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(editor.getText()).toBe("title={ABC}");
  });
});

it("changes many lines of a file with mixed line endings quickly", () => {
  const entry = (i: number) => `@book{a${i},\r\n title = {Data},\r\n author = {Smith},\r\n year = {2026}\n}\n`;
  const text = Array.from({ length: 6000 }, (_, i) => entry(i)).join("");
  editor.load(text);
  const changes = [...editor.view.state.doc.toString().matchAll(/ = /g)].map(({ index }) => ({ from: index, to: index + 3, insert: "=" }));
  const start = performance.now();
  editor.view.dispatch({ changes });
  expect(performance.now() - start).toBeLessThan(500);
  expect(editor.getText()).toBe(text.replaceAll(" = ", "="));
});

describe("search panel", () => {
  const field = (name: string) => editor.view.dom.querySelector<HTMLInputElement>(`.cm-search [name=${name}]`)!;
  const fill = (name: string, value: string) => {
    field(name).value = value;
    field(name).dispatchEvent(new Event("change"));
  };

  it("replaces plain text literally, so that LaTeX commands survive", () => {
    editor.load("title={foo foo}");
    editor.openSearch();
    fill("search", "foo");
    fill("replace", "\\textit{Bar}");
    field("replaceAll").click();
    expect(editor.getText()).toBe("title={\\textit{Bar} \\textit{Bar}}");
  });

  it("uses pasted text at once, without a key press in the field", () => {
    const paste = (name: string, value: string) => {
      field(name).value = value;
      field(name).dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertFromPaste" }));
    };
    editor.load("title={Old}, note={Other}");
    editor.view.dispatch({ selection: { anchor: 7, head: 10 } });
    editor.openSearch();
    paste("replace", "New");
    const enter = { key: "Enter", keyCode: 13, bubbles: true }; // CodeMirror looks at the code.
    field("replace").dispatchEvent(new KeyboardEvent("keydown", enter));
    expect(editor.getText()).toBe("title={New}, note={Other}");
    paste("search", "Other");
    field("replaceAll").click();
    expect(editor.getText()).toBe("title={New}, note={New}");
  });

  it("finds a selected LaTeX command", () => {
    editor.load("\\textit{a} \\textit{b}");
    editor.view.dispatch({ selection: { anchor: 0, head: 7 } });
    editor.openSearch();
    field("next").click();
    expect(editor.view.state.selection.main.from).toBe(11);
  });

  it("keeps the usual meaning of backslashes in regular expressions", () => {
    editor.load("a1 a2");
    editor.openSearch();
    field("re").checked = true;
    fill("search", "a(\\d)");
    fill("replace", "$1\\n");
    field("replaceAll").click();
    expect(editor.getText()).toBe("1\n 2\n");
  });

  it("starts empty if several lines are selected", () => {
    editor.load("title={foo\nbar},\nnote={foobar}");
    editor.view.dispatch({ selection: { anchor: 7, head: 14 } });
    editor.openSearch();
    expect(field("search").value).toBe("");
    fill("replace", "new");
    field("replaceAll").click();
    expect(editor.getText()).toBe("title={foo\nbar},\nnote={foobar}");
  });

  it("selects all matches", () => {
    editor.load("title={foo foo}");
    editor.openSearch();
    fill("search", "foo");
    field("select").click();
    expect(editor.view.state.selection.ranges).toHaveLength(2);
  });
});

describe("mixed line endings", () => {
  it("does not split a CRLF when typing at the end of a line", () => {
    editor.load("a\r\nb\nc");
    cursorLineEnd(editor.view);
    type(editor.view.state.selection.main.head, "X");
    expect(editor.getText()).toBe("aX\r\nb\nc");
  });

  it("joins lines as a whole, and undo and redo restore the line break", () => {
    editor.load("a\nb\r\nc\nd");
    editor.view.dispatch({ selection: { anchor: 4 } });
    deleteCharBackward(editor.view);
    expect(editor.getText()).toBe("a\nbc\nd");
    undo(editor.view);
    expect(editor.getText()).toBe("a\nb\r\nc\nd");
    redo(editor.view);
    expect(editor.getText()).toBe("a\nbc\nd");
  });

  it("gives new lines the most common line break of the file", () => {
    editor.load("a\r\nb\nc\r\n");
    type(1, "\nx");
    expect(editor.getText()).toBe("a\r\nx\r\nb\nc\r\n");
  });

  it("keeps a new blank line after a lone CR", () => {
    editor.load("a\rb\nc");
    type(2, "\n");
    expect(readLineBreaks(editor.getText()).text).toBe("a\n\nb\nc");
  });

  it("matches a model of the file after every random edit, undo and redo", () => {
    let seed = 7;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const pick = (parts: string[], n: number) => Array.from({ length: n }, () => parts[random(parts.length)]!);
    // One item per position in the document. A line break is one item, whatever its kind.
    for (let round = 0; round < 300; round++) {
      let model = pick(["a", "b", "\n", "\r\n"], 12);
      const states = [model];
      editor.load(model.join(""));
      const count = (kind: string) => model.filter((item) => item === kind).length;
      const common = count("\r\n") > count("\n") ? "\r\n" : "\n";
      for (let step = 0; step < 6; step++) {
        const from = random(model.length + 1);
        const to = Math.min(from + random(4), model.length);
        const insert = pick(["a", " ", "\n"], random(3));
        editor.view.dispatch({ changes: { from, to, insert: insert.join("") }, annotations: isolateHistory.of("full") });
        if (from === to && insert.length === 0) continue;
        model = [...model.slice(0, from), ...insert.map((i) => (i === "\n" ? common : i)), ...model.slice(to)];
        states.push(model);
        expect(editor.getText()).toBe(model.join(""));
      }
      for (const state of states.slice(0, -1).reverse()) {
        undo(editor.view);
        expect(editor.getText()).toBe(state.join(""));
      }
      for (const state of states.slice(1)) {
        redo(editor.view);
        expect(editor.getText()).toBe(state.join(""));
      }
    }
  });

  it("writes text that reads back as the same lines", () => {
    let seed = 11;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const text = (n: number) => Array.from({ length: n }, () => ["a", "\n", "\r\n", "\r"][random(4)]).join("");
    for (let round = 0; round < 500; round++) {
      editor.load(text(10));
      const from = random(editor.view.state.doc.length + 1);
      type(from, text(random(3)), Math.min(from + random(3), editor.view.state.doc.length));
      expect(readLineBreaks(editor.getText()).text).toBe(editor.view.state.doc.toString());
    }
  });
});

describe("syntax colours", () => {
  const styled = () =>
    [...editor.view.contentDOM.querySelectorAll("[class^=bib-]")].map((e) => `${e.className}:${e.textContent}`);

  it("marks tokens with classes", () => {
    editor.load("% x\n@misc{k, year = 1}");
    expect(styled()).toEqual([
      "bib-comment:% x",
      "bib-type:@misc",
      "bib-punctuation:{",
      "bib-key:k",
      "bib-punctuation:,",
      "bib-field:year",
      "bib-punctuation:=",
      "bib-value:1",
      "bib-punctuation:}",
    ]);
  });

  it("follows edits", () => {
    editor.load("x");
    type(0, "@misc{k}", 1);
    expect(styled()).toContain("bib-type:@misc");
  });
});

describe("configure", () => {
  const seen = () => ({
    numbers: editor.view.dom.querySelector(".cm-lineNumbers") !== null,
    wrapping: editor.view.contentDOM.classList.contains("cm-lineWrapping"),
  });

  it("shows line numbers and wraps lines by default", () => {
    expect(seen()).toEqual({ numbers: true, wrapping: true });
  });

  it("switches each option by itself, also for the next file", () => {
    editor.configure({ lineNumbers: false, lineWrapping: true });
    expect(seen()).toEqual({ numbers: false, wrapping: true });
    editor.configure({ lineNumbers: true, lineWrapping: false });
    editor.load("@misc{next,}");
    expect(seen()).toEqual({ numbers: true, wrapping: false });
  });

  it("keeps cursor and undo history", () => {
    editor.load("ab");
    editor.view.dispatch({ changes: { from: 1, insert: "X" }, selection: { anchor: 2 }, userEvent: "input" });
    editor.configure({ lineNumbers: false, lineWrapping: false });
    expect(editor.view.state.selection.main.head).toBe(2);
    expect(undo(editor.view)).toBe(true);
    expect(editor.getText()).toBe("ab");
  });
});
