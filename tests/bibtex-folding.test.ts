import { Text } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { entryFoldRange } from "../src/editor/bibtex-folding";

/** The document after folding the entry on the given line, with "..." for the hidden part. */
function folded(text: string, lineNumber = 1): string | null {
  const doc = Text.of(text.split("\n"));
  const range = entryFoldRange(doc, doc.line(lineNumber).from);
  return range && `${text.slice(0, range.from)}...${text.slice(range.to)}`;
}

describe("entryFoldRange", () => {
  it.each([
    ["an entry", "@misc{k,\n f = {a}\n}\nrest", "@misc{k,...}\nrest"],
    ["nested braces", "@misc{k,\n f = {a {b}\n c}\n}\n@misc{l}", "@misc{k,...}\n@misc{l}"],
    ["a closing brace after the last field", "@misc{k,\n f = {a}}\n", "@misc{k,...}\n"],
    ["parentheses", "@misc(k,\n f = {a) b}\n)\n", "@misc(k,...)\n"],
    ["a quoted value with a parenthesis", '@misc(k,\n f = "a) b"\n)\n', "@misc(k,...)\n"],
    ["past a brace in a % line", "@misc{k,\n % }\n year = 2024\n}\n", "@misc{k,...}\n"],
    ["an entry with the bracket on the next line", "@misc\n{k,\n year = 2024\n}\n", "@misc...}\n"],
    ["a comment block with an indented bracket", "@comment\n  {\nx\n}\n", "@comment...}\n"],
    ["a comment block with % before the bracket", "@comment % x\n{\nx\n}\n", "@comment % x...}\n"],
    ["an entry with a % line before the bracket", "@misc\n% x\n{k,\n}\n", "@misc...}\n"],
    ["a type with a hyphen", "@software-version{k,\n}\n", "@software-version{k,...}\n"],
    ["a comment in parentheses", "@comment(\n@misc{k,\n}\n)\nrest", "@comment(...)\nrest"],
    ["a comment block with entries", "@comment{\n@misc{k,\n}\n}\nrest", "@comment{...}\nrest"],
  ])("folds %s", (_name, text, expected) => {
    expect(folded(text)).toBe(expected);
  });

  it.each([
    ["a one-line entry", "@misc{k, f = 1}\nrest"],
    ["text", "text {\n}"],
    ["a field line", " f = {\n a}"],
    ["a type without a bracket", "@misc\ntext {\n}"],
    ["@comment without a brace", "@comment text\n}"],
  ])("does not fold %s", (_name, text) => {
    expect(folded(text)).toBeNull();
  });

  it("stops an unclosed entry before the next one", () => {
    expect(folded("@misc{k,\n f = {a\n\n@book{b,\n}")).toBe("@misc{k,...\n\n@book{b,\n}");
  });

  it("does not fold a line in a value that only looks like a block", () => {
    const text = "@misc{a,\n note={Example syntax:\n  @comment(text here\n }}\n@misc{active, year=2024}\n";
    expect(folded(text, 3)).toBeNull();
    expect(folded(text, 1)).toBe("@misc{a,...}\n@misc{active, year=2024}\n");
  });

  it("does not start a fold inside a comment block", () => {
    const text = "@comment{\n@comment(\n}\n@misc{active,\n year=2024\n}\n";
    expect(folded(text, 2)).toBeNull();
    expect(folded(text, 1)).toBe("@comment{...}\n@misc{active,\n year=2024\n}\n");
    expect(folded(text, 4)).toBe("@comment{\n@comment(\n}\n@misc{active,...}\n");
    expect(folded("@comment{\n@misc{hidden,\n x=1\n}\n}\n", 2)).toBeNull();
  });

  it("folds @comment only where a block really starts", () => {
    const inValue = "@misc{a,\n note={Example:\n@comment(\n}}\n@misc{active,year=2024}\n@misc{c, note={1) Read}}\n";
    expect(folded(inValue, 3)).toBeNull();
    const realOneBehind = "@misc{a, note={Example:\n@comment(}} @comment{hi}\n@misc{active, year=2024}\n% )\n";
    expect(folded(realOneBehind, 2)).toBeNull();
    expect(folded("@comment(\nx\n)\n@misc{b}\n", 1)).toBe("@comment(...)\n@misc{b}\n");
    expect(folded("@comment\n{a note}\n@misc{b,year=2023}", 1)).toBe("@comment...}\n@misc{b,year=2023}");
  });

  it("is not misled by a mention of a comment block in a value", () => {
    const text = "@misc{a,\n note={see\n x @comment{ y\n}}\n@misc{b,\n x=1\n}\n";
    expect(folded(text, 5)).toBe("@misc{a,\n note={see\n x @comment{ y\n}}\n@misc{b,...}\n");
  });

  it("stops an unclosed entry before a comment block", () => {
    expect(folded("@misc{a,\n title={open\n@comment{keep}\n@book{b,}")).toBe("@misc{a,...\n@comment{keep}\n@book{b,}");
  });

  it("stops an unclosed entry before an indented one", () => {
    expect(folded("@misc{k,\n title={open\n  @book{b,\n  }")).toBe("@misc{k,...\n  @book{b,\n  }");
  });

  it("folds an unclosed last entry up to the end of its text", () => {
    expect(folded("@misc{k,\n f = {a\n\n")).toBe("@misc{k,...\n\n");
  });
});
