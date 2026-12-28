import { redo, undo } from "@codemirror/commands";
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
    type(editor.getText().indexOf("b"), "X");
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

  it("keeps the user's undo steps and does not undo the external change", () => {
    editor.load("one\ntwo\n");
    type(0, "X");
    editor.update("Xone\ntwo\nthree\n");
    undo(editor.view);
    expect(editor.getText()).toBe("one\ntwo\nthree\n");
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
});
