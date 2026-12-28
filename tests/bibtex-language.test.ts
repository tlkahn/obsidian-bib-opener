import { classHighlighter, highlightTree } from "@lezer/highlight";
import { describe, expect, it } from "vitest";
import { bibtexLanguage } from "../src/editor/bibtex-language";

/** Tokens as "kind:text", without unstyled text. Neighbours of the same kind are joined. */
function tokens(text: string): string[] {
  const result: string[] = [];
  highlightTree(bibtexLanguage.parser.parse(text), classHighlighter, (from, to, classes) => {
    const kind = classes.split(" ")[0]?.replace("tok-", "") ?? "";
    result.push(`${kind}:${text.slice(from, to)}`);
  });
  return result;
}
const without = (kind: string, list: string[]) => list.filter((t) => !t.startsWith(`${kind}:`));
const styled = (text: string) => without("punctuation", tokens(text));

describe("entries", () => {
  it("marks type, key, field name and punctuation", () => {
    expect(tokens("@book{knuth:84,\n  year = 1984,\n}")).toEqual([
      "keyword:@book",
      "punctuation:{",
      "labelName:knuth:84",
      "punctuation:,",
      "propertyName:year",
      "punctuation:=",
      "number:1984",
      "punctuation:,",
      "punctuation:}",
    ]);
  });

  it("accepts spaces, line breaks and parentheses around the parts", () => {
    expect(styled("@Book (\n  key ,\n  note = {a) b}\n)\nafter")).toEqual([
      "keyword:@Book",
      "labelName:key",
      "propertyName:note",
      "string:{a) b}",
      "comment:after",
    ]);
  });

  it("marks field names with dashes, digits and colons", () => {
    expect(styled("@misc{k, date-added = 1, bdsk-url-1 = 2, a:b = 3}")).toContain("propertyName:bdsk-url-1");
  });

  it("handles an entry without a key or fields", () => {
    expect(styled("@misc{}\n@misc{k}")).toEqual(["keyword:@misc", "keyword:@misc", "labelName:k"]);
  });
});

describe("values", () => {
  const value = (text: string) => styled(`@misc{k, f = ${text}, g = 1}`).slice(3, -2);

  it.each([
    ["{a {B} c}", ["string:{a {B} c}"]],
    ['"a {"} c"', ['string:"a {"} c"']],
    ['"M{\\"u}ller"', ['string:"M{\\"u}ller"']],
    ["{100% @home, x = 1}", ["string:{100% @home, x = 1}"]],
    ["jan", ["variableName:jan"]],
    ['"1~" # jan', ['string:"1~"', "variableName:jan"]],
  ])("marks %s", (text, expected) => {
    expect(value(text)).toEqual(expected);
  });

  it("counts escaped braces, as BibTeX does", () => {
    expect(styled("@misc{k, f = {\\{}, g = 1}").slice(3)).toEqual(["string:{\\{}, g = 1}"]);
  });

  it("continues a value over lines", () => {
    expect(styled("@misc{k,\n f = {a\n  b},\n g = 1}")).toEqual([
      "keyword:@misc",
      "labelName:k",
      "propertyName:f",
      "string:{a",
      "string:b}",
      "propertyName:g",
      "number:1",
    ]);
  });
});

describe("special entries", () => {
  it("treats @string as a macro definition", () => {
    expect(styled('@STRING{acm = "ACM"}')).toEqual(["keyword:@STRING", "propertyName:acm", 'string:"ACM"']);
  });

  it("treats @preamble as a value", () => {
    expect(styled('@preamble{"\\newcommand" # x}')).toEqual([
      "keyword:@preamble",
      'string:"\\newcommand"',
      "variableName:x",
    ]);
  });

  it("treats @comment as a comment up to its closing brace", () => {
    expect(tokens("@comment{a {b}\n c} d\n@misc{k}").map((t) => t.split(":")[0])).toEqual([
      "comment",
      "comment",
      "comment",
      "keyword",
      "punctuation",
      "labelName",
      "punctuation",
    ]);
  });

  it("treats @comment without a brace as a comment to the end of the line", () => {
    expect(styled("@comment hello {\n@misc{k}")).toEqual(["comment:@comment hello {", "keyword:@misc", "labelName:k"]);
  });
});

describe("comments", () => {
  it("marks text outside entries", () => {
    expect(styled("me@home.org wrote\n% x\n@misc{k}")).toEqual([
      "comment:me@home.org wrote",
      "comment:% x",
      "keyword:@misc",
      "labelName:k",
    ]);
  });

  it("marks % lines between fields", () => {
    expect(styled("@misc{k,\n % f = {,\n g = 1}")).toEqual([
      "keyword:@misc",
      "labelName:k",
      "comment:% f = {,",
      "propertyName:g",
      "number:1",
    ]);
  });
});

it("knows an entry behind another one, with the bracket on the next line", () => {
  for (const between of [" ", " and ", ""]) {
    const seen = styled(`@misc{a}${between}@book\n{b}`).filter((part) => /^(?:keyword|labelName)/.test(part));
    expect(seen).toEqual(["keyword:@misc", "labelName:a", "keyword:@book", "labelName:b"]);
  }
});

it("knows entry types with accents", () => {
  const seen = styled("@misc{open,\n@th\u00e8se{k,\n year=2024\n}\n@the\u0300se{l}");
  expect(seen.filter((part) => /^(?:keyword|labelName)/.test(part))).toEqual([
    "keyword:@misc",
    "labelName:open",
    "keyword:@th\u00e8se",
    "labelName:k",
    "keyword:@the\u0300se",
    "labelName:l",
  ]);
});

describe("@comment", () => {
  const keysOf = (text: string) => styled(text).filter((part) => part.startsWith("labelName"));

  it.each(["@comment(", "@comment", "@comment % x"])("%s in a value does not hide the entries below", (line) => {
    const text = `@misc{a,\n note={Example:\n${line}\n}}\n@misc{b,year=2024}\n@misc{c, note={1) Read}}`;
    expect(keysOf(text)).toEqual(["labelName:a", "labelName:b", "labelName:c"]);
  });

  it("can follow text, with the bracket on the next line", () => {
    expect(keysOf("comment @comment\n{\n@misc{hidden,\n x=1\n}\n}\n@misc{active}")).toEqual(["labelName:active"]);
  });
});

describe("percent signs before the key", () => {
  it.each(["@misc{key%old}\n , year=1}", "@misc(key%old)\n , year=1)"])("end the key in %j", (text) => {
    expect(without("comment", styled(text))).toEqual(["keyword:@misc", "labelName:key", "propertyName:year", "number:1"]);
  });

  it("can follow @comment", () => {
    const text = "@comment % x\n{\n@misc{hidden, year=1}\n}\n@misc{active}";
    expect(without("comment", styled(text))).toEqual(["keyword:@misc", "labelName:active"]);
  });

  it.each(["@misc{% note\n  abc, year=1}", "@misc % note\n{abc, year=1}", "@misc\n% note {x,\n{abc, year=1}"])(
    "start a comment in %j",
    (text) => {
      expect(without("comment", styled(text))).toEqual(["keyword:@misc", "labelName:abc", "propertyName:year", "number:1"]);
    },
  );
});

describe("percent signs outside entries", () => {
  it.each([
    "  % @article{old, title={Old}}\n@misc{active}",
    "% @comment{\n@misc{active}\n% }",
    "text % @misc{old}\n@misc{active}",
  ])("start a comment in %j", (text) => {
    expect(without("comment", styled(text))).toEqual(["keyword:@misc", "labelName:active"]);
  });
});

describe("recovery", () => {
  it("finds types that stand alone on their line", () => {
    const text = "@misc\n{a,\n title={open\n@book\n{b,\n}\n@misc\n{c,\n}";
    expect(styled(text).filter((t) => t.startsWith("labelName"))).toEqual(["labelName:a", "labelName:b", "labelName:c"]);
  });

  it("does not take a mention at the start of a line in a value for an entry", () => {
    expect(styled("@misc{a, abstract={see\n@smith (2020) for details.}}").slice(3)).toEqual([
      "string:{see",
      "string:@smith (2020) for details.}",
    ]);
  });

  it.each(["@misc{a,\n f = {open\n", '@misc{a,\n f = "open\n', "@misc{a,\n f = 1\n", "@misc{a\n", "@misc\n"])(
    "%j does not swallow the next entry",
    (broken) => {
      expect(styled(`${broken}@book{b,\n year = 1}`).slice(-4)).toEqual([
        "keyword:@book",
        "labelName:b",
        "propertyName:year",
        "number:1",
      ]);
    },
  );

  it("finds indented entries after an open brace", () => {
    const text = "@misc{k,\n title={open\n  @book{b,\n    year=2024\n  }\n  @misc{c, year=2025}";
    expect(styled(text).filter((t) => t.startsWith("keyword"))).toEqual(["keyword:@misc", "keyword:@book", "keyword:@misc"]);
  });

  it("does not take a mention in a wrapped value for an entry", () => {
    expect(styled("@misc{k, abstract = {as\n  @smith (2020) and\n  @lee{x} show}}").slice(3)).toEqual([
      "string:{as",
      "string:@smith (2020) and",
      "string:@lee{x} show}",
    ]);
  });

  it.each([
    "@comment\n{\n@misc{hidden, title = {x}}\n}\n@misc{active}",
    "@comment(\n@misc{hidden, title = {x}}\n)\n@misc{active}",
  ])("keeps entries disabled in %j", (text) => {
    expect(without("comment", styled(text))).toEqual(["keyword:@misc", "labelName:active"]);
  });

  it("accepts a hyphen in the type", () => {
    expect(styled("@software-version{k}")).toEqual(["keyword:@software-version", "labelName:k"]);
  });

  it("keeps entries inside @comment{...} disabled", () => {
    expect(styled("@comment{\n@book{b,\n year = 1}\n}\n@misc{k}")).toEqual([
      "comment:@comment{",
      "comment:@book{b,",
      "comment:year = 1}",
      "comment:}",
      "keyword:@misc",
      "labelName:k",
    ]);
  });
});

it("gets through any input", () => {
  const parts = ["@", "misc", "comment", "string", "{", "}", "(", ")", '"', ",", "=", "#", "%", "\\", "1", " ", "\n", "\r", "é"];
  let seed = 1;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 3000; i++) {
    const text = Array.from({ length: 25 }, () => parts[Math.floor(random() * parts.length)]).join("");
    expect(() => tokens(text), JSON.stringify(text)).not.toThrow();
  }
});
