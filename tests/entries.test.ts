import { describe, expect, it } from "vitest";
import { pandocCitation } from "../src/bib/citation";
import { readEntries } from "../src/bib/entries";

const first = (text: string) => readEntries(text)[0];
const keys = (text: string) => readEntries(text).map((e) => e.key);

describe("readEntries", () => {
  it("reads an entry with its position", () => {
    const text = "note\n@Article{knuth:84,\n  Author = {Knuth, Donald},\n  title = {Literate\n    {P}rogramming},\n  year = 1984\n}\n";
    expect(readEntries(text)).toEqual([
      {
        key: "knuth:84",
        type: "article",
        title: "Literate Programming",
        author: "Knuth, Donald",
        year: "1984",
        firstLine: 1,
        lastLine: 6,
        occurrence: 0,
      },
    ]);
  });

  it.each([
    ["year = {2020}", "2020"],
    ['year = "2020"', "2020"],
    ["date = {2021-03-04}", "2021"],
    ["date = {2021}, year = {2020}", "2020"],
    ["note = {2020}", ""],
    ["year = {in press}", "in press"],
  ])("takes the year from %s", (field, year) => {
    expect(first(`@misc{k, ${field}}`)?.year).toBe(year);
  });

  it("uses the editor if there is no author", () => {
    expect(first("@book{k, editor = {E}}")?.author).toBe("E");
    expect(first("@book{k, editor = {E}, author = {A}}")?.author).toBe("A");
  });

  it("joins the parts of a value", () => {
    expect(first('@misc{k, title = "A " # {b} # { C}}')?.title).toBe("A b C");
    expect(first('@misc{k, title = "A" # \n "B"}')?.title).toBe("AB");
  });

  it("does not take booktitle for the title", () => {
    expect(first("@misc{k, booktitle = {B}, title = {T}}")?.title).toBe("T");
  });

  it("skips everything that is not an entry", () => {
    expect(keys('@string{a = "x"}\n@preamble{"y"}\n@comment{@book{c,}}\ntext a@b.c\n@misc{k,}\n@misc{}')).toEqual(["k"]);
  });

  it("goes on after an entry with an open brace", () => {
    const entries = readEntries("@misc{a,\n title = {open\n\n@misc{b,\n}\n@misc{c");
    expect(entries.map((e) => [e.key, e.firstLine, e.lastLine])).toEqual([
      ["a", 0, 2],
      ["b", 3, 4],
      ["c", 5, 5],
    ]);
  });

  it("ends an open entry on the line before an indented one or a comment block", () => {
    const lines = (text: string) => readEntries(text).map((e) => [e.key, e.firstLine, e.lastLine]);
    expect(lines("@misc{a, title={open\n  @book{b,\n year={2020}}")).toEqual([
      ["a", 0, 0],
      ["b", 1, 2],
    ]);
    expect(lines("@misc{a, title={open\n@comment{x\n}\n@misc{b}")).toEqual([
      ["a", 0, 0],
      ["b", 3, 3],
    ]);
  });

  it("reads the key after a percent comment", () => {
    expect(keys("@misc{% important\n  abc, title={Yes}}\n@misc % important\n{def, title={Yes}}")).toEqual(["abc", "def"]);
  });

  it("starts at the line with the type, also with a % line before the bracket", () => {
    expect(first("@misc\n% note\n{abc,\n}")).toMatchObject({ key: "abc", firstLine: 0, lastLine: 3 });
  });

  it("skips disabled entries and mentions", () => {
    expect(keys("% @book{hidden, title={x}}\n@book{real, abstract={see\n@smith (2020) for more}}")).toEqual(["real"]);
  });

  it("removes the quotes around a value, but not the ones in it", () => {
    expect(first('@misc{a, title={An "example"}}')?.title).toBe('An "example"');
    expect(first('@misc{a, author="M{\\"u}ller"}')?.author).toBe('M\\"uller');
    expect(first('@misc{a, title="one\n two" # "" # " three"}')?.title).toBe("one two three");
  });

  it("reads several entries on one line and keeps duplicates", () => {
    expect(keys("@misc{a} @misc{b} @misc(a)")).toEqual(["a", "b", "a"]);
  });
});

describe("pandocCitation", () => {
  it.each([
    ["knuth1984", "[@knuth1984]"],
    ["knuth:84a", "[@knuth:84a]"],
    ["DBLP:conf/x/Y-12_3", "[@DBLP:conf/x/Y-12_3]"],
    ["Müller2020", "[@Müller2020]"],
    ["_a", "[@_a]"],
    ["a::b", "[@{a::b}]"],
    ["a.", "[@{a.}]"],
    ["smith(2000)", "[@{smith(2000)}]"],
    ["o'neil", "[@{o'neil}]"],
  ])("cites %s as %s", (key, expected) => {
    expect(pandocCitation(key)).toBe(expected);
  });
});
