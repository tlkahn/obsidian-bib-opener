import { cursorLineEnd, deleteCharBackward, redo, undo } from "@codemirror/commands";
import { foldCode, foldedRanges } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BibEditor } from "../src/editor/bib-editor";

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

  it("opens a fold that an external change touches, so that it cannot hide a new entry", () => {
    editor.load("@misc{a,\n year=2023\n}\n");
    foldCode(editor.view);
    editor.update("@misc{a,\n year=2024\n}\n@misc{b,\n year=2025\n}\n");
    expect(foldedRanges(editor.view.state).size).toBe(0);
  });

  it("keeps a fold that an external change does not touch", () => {
    editor.load("@misc{a,\n year=2023\n}\n");
    foldCode(editor.view);
    editor.update("% new\n@misc{a,\n year=2023\n}\n@misc{b,\n}\n");
    const folds: string[] = [];
    foldedRanges(editor.view.state).between(0, 1e9, (from, to) => void folds.push(editor.view.state.sliceDoc(from, to)));
    expect(folds).toEqual(["\n year=2023\n"]);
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

  it("returns to the original after undoing any edits, and to the result after redoing them", () => {
    let seed = 7;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const parts = ["a", "bc", "\n", "\r\n", "\r", "\n\n"];
    const text = (n: number) => Array.from({ length: n }, () => parts[random(parts.length)]).join("");
    for (let round = 0; round < 200; round++) {
      const original = text(12);
      editor.load(original);
      for (let step = 0; step < 6; step++) {
        const from = random(editor.view.state.doc.length + 1);
        type(from, text(random(3)), Math.min(from + random(4), editor.view.state.doc.length));
      }
      const result = editor.getText();
      while (undo(editor.view)) {
        // Undo everything.
      }
      expect(editor.getText()).toBe(original);
      while (redo(editor.view)) {
        // Redo everything.
      }
      expect(editor.getText()).toBe(result);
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
