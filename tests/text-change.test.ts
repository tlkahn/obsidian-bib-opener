import { describe, expect, it } from "vitest";
import { fieldFinder, lineChanges, minimalChange } from "../src/editor/text-change";

describe("minimalChange", () => {
  it("returns null for equal texts", () => {
    expect(minimalChange("abc", "abc")).toBeNull();
  });

  it.each([
    ["insert at start", "bc", "abc", { from: 0, to: 0, insert: "a" }],
    ["insert in the middle", "ac", "abc", { from: 1, to: 1, insert: "b" }],
    ["insert at end", "ab", "abc", { from: 2, to: 2, insert: "c" }],
    ["delete", "abc", "ac", { from: 1, to: 2, insert: "" }],
    ["replace", "abc", "aXYc", { from: 1, to: 2, insert: "XY" }],
    ["fill an empty text", "", "abc", { from: 0, to: 0, insert: "abc" }],
    ["empty a text", "abc", "", { from: 0, to: 3, insert: "" }],
    ["grow a run of equal characters", "aa", "aaa", { from: 2, to: 2, insert: "a" }],
    ["shrink a run of equal characters", "aaa", "aa", { from: 2, to: 3, insert: "" }],
  ])("%s", (_name, before, after, expected) => {
    expect(minimalChange(before, after)).toEqual(expected);
  });
});

describe("surrogate pairs", () => {
  it.each([
    ["same first half", "{\u{20000}abc}", "{\u{20001}xyz}"],
    ["same second half", "{\u{20000}}", "{\u{20400}}"],
    ["inserted next to an equal one", "\u{20000}", "\u{20000}\u{20000}"],
  ])("are never split: %s", (_name, before, after) => {
    const { from, to, insert } = minimalChange(before, after)!;
    const whole = (text: string) => !/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/.test(text);
    for (const part of [before.slice(0, from), before.slice(from, to), before.slice(to), insert]) {
      expect(whole(part), JSON.stringify(part)).toBe(true);
    }
    expect(before.slice(0, from) + insert + before.slice(to)).toBe(after);
  });
});

describe("lineChanges", () => {
  const apply = (text: string, changes: { from: number; to: number; insert: string }[]) =>
    [...changes].reverse().reduce((t, { from, to, insert }) => t.slice(0, from) + insert + t.slice(to), text);

  it("returns one change per changed block and leaves the lines between alone", () => {
    expect(lineChanges("one\nto\nthree\n", "ONE\nto\nTHREE\n")).toEqual([
      { from: 0, to: 3, insert: "ONE" },
      { from: 7, to: 12, insert: "THREE" },
    ]);
  });

  it("separates changes within one line", () => {
    expect(lineChanges("@book{a,title={ABC},year={2020}}", "@book{b,title={ABC},year={2021}}")).toEqual([
      { from: 6, to: 7, insert: "b" },
      { from: 29, to: 30, insert: "1" },
    ]);
  });

  it("keeps a word that got longer in its own entry", () => {
    const after = "@book{a,title={Database}}\n@book{b,title={Data Structures}}\n";
    expect(lineChanges("@book{a,title={Data}}\n", after)).toEqual([
      { from: 19, to: 19, insert: "base" },
      { from: 22, to: 22, insert: "@book{b,title={Data Structures}}\n" },
    ]);
  });

  it("pairs lines by entry key and field name", () => {
    expect(lineChanges("@book{a,title={A}}\n", "@book{a,title={Z}}\n@book{b,title={A}}\n")).toEqual([
      { from: 15, to: 16, insert: "Z" },
      { from: 19, to: 19, insert: "@book{b,title={A}}\n" },
    ]);
    expect(lineChanges(" title={Old},\n", " year={Old},\n title = {New},\n")).toEqual([
      { from: 0, to: 0, insert: " year={Old},\n" },
      { from: 6, to: 6, insert: " " },
      { from: 7, to: 7, insert: " " },
      { from: 8, to: 11, insert: "New" },
    ]);
  });

  it("adds and removes a field between words, even if its name starts like the next one", () => {
    const [short, long] = ["@book{a,title={Old}}", "@book{a,titleaddon={Extra},title={Old}}"];
    expect(lineChanges(short, long)).toEqual([{ from: 8, to: 8, insert: "titleaddon={Extra}," }]);
    expect(lineChanges(long, short)).toEqual([{ from: 8, to: 27, insert: "" }]);
  });

  it("returns no change for equal texts", () => {
    expect(lineChanges("a\nb", "a\nb")).toEqual([]);
  });

  it("rebuilds the target for any input", () => {
    let seed = 3;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const text = () => Array.from({ length: random(12) }, () => ["a\n", "b\n", "c\n", "\n", "ab"][random(5)]).join("");
    for (let i = 0; i < 5000; i++) {
      const [before, after] = [text(), text()];
      const changes = lineChanges(before, after);
      expect(changes && apply(before, changes), JSON.stringify([before, after])).toBe(after);
    }
  });

  it("compares only start and end when the texts have too little in common", () => {
    const lines = (word: string, n: number) => Array.from({ length: n }, (_, i) => `${word}${i}\n`).join("");
    const [head, tail] = ["@book{a,\n", "@book{z}\n"];
    const before = head + lines("a", 501) + tail;
    const changes = lineChanges(before, head + lines("b", 500) + tail);
    expect(changes).toHaveLength(1);
    expect(changes[0]!.from).toBeGreaterThanOrEqual(head.length);
    expect(changes[0]!.to).toBeLessThanOrEqual(before.length - tail.length);
  });

  it("handles a small change in a big file quickly", () => {
    const lines = Array.from({ length: 50000 }, (_, i) => `line ${i % 100}\n`);
    const before = lines.join("");
    const after = ["new\n", ...lines, "end"].join("");
    const start = performance.now();
    expect(lineChanges(before, after)).toHaveLength(2);
    expect(performance.now() - start).toBeLessThan(1000);
  });
});

describe("fieldFinder", () => {
  const follow = (before: string, after: string) => {
    const position = before.indexOf("|");
    const found = fieldFinder(before.replace("|", ""), after).cursor(position);
    return found?.isSameField ? `${after.slice(0, found.position)}|${after.slice(found.position)}` : null;
  };

  it("finds the field again when entries change places", () => {
    expect(follow("@book{a,title={O|ld}}\n@book{b,title={Other}}\n", "@book{b,title={Other}}\n@book{a,title={Old}}\n")).toBe(
      "@book{b,title={Other}}\n@book{a,title={O|ld}}\n",
    );
    expect(follow("@book{a,\n year=20|20\n}\n@book{b,\n year=2020\n}\n", "@book{b,\n year=2020\n}\n@book{a,\n note=x,\n year=2020\n}\n")).toBe(
      "@book{b,\n year=2020\n}\n@book{a,\n note=x,\n year=20|20\n}\n",
    );
  });

  it("does not depend on the layout", () => {
    const [flat, wide] = ["@book{a,title={O|ld},year={1}}", "@book{a,\n  title = {O|ld},\n  year  = {1}\n}"];
    expect(follow(flat, wide.replace("|", ""))).toBe(wide);
    expect(follow(wide, flat.replace("|", ""))).toBe(flat);
    expect(follow(flat, "@book{a,\n  year = {2},\n  title = {Old name}\n}")).toBe("@book{a,\n  year = {2},\n  title = {O|ld name}\n}");
    expect(follow("@book{a|b,\n x=1}", "@book{ab, x=1, y=2}")).toBe("@book{a|b, x=1, y=2}");
  });

  it("stays behind the closing bracket", () => {
    const wide = "@book{a,\n x={1},\n y=2\n}\n";
    expect(follow("@book{a,x={1}}\n|", wide)).toBe(`${wide}|`);
    expect(follow("@book{a,x={1}}|\n", wide)).toBe("@book{a,\n x={1},\n y=2\n}|\n");
    expect(follow("@book{a,x=1|}\n", "@book{a,x=1,y=2}\n")).toBe("@book{a,x=1|,y=2}\n");
  });

  it("knows entry types and names with accents", () => {
    expect(follow("@thèse{a,\n année=1|}\n@thèse{b}", "@thèse{b}\n@thèse{a,\n x=1,\n année=1}")).toBe("@thèse{b}\n@thèse{a,\n x=1,\n année=1|}");
  });

  it("tells keys and fields that occur several times apart by their number", () => {
    expect(follow("@book{a,x=1}\n@book{a,x=1|}", "@book{a,x=1}\n@book{c}\n@book{a,x=1}")).toBe("@book{a,x=1}\n@book{c}\n@book{a,x=1|}");
    expect(follow("@book{a,x=1,x=1|}", "@book{a,x=1,y=1,x=1}")).toBe("@book{a,x=1,y=1,x=1|}");
  });

  it("does not take a part of a value for a field", () => {
    for (const [open, close] of [["{", "}"], ['"', '"'], ["{{", "}}"]]) {
      const entry = (title: string, note: string) => `@article{a,title=${open}${title}${close},note=${open}${note}${close}}`;
      expect(follow(entry("A study of n=10|0", "100"), entry("A study of 100", "n=100"))).toBe(entry("A study of 10|0", "n=100"));
    }
    expect(follow('@misc(a,x="1) {"} y=2",z=3|)', '@misc(a,w=0,x="1) {"} y=2",z=3)')).toBe('@misc(a,w=0,x="1) {"} y=2",z=3|)');
  });

  it("stays in the value when quotes become braces", () => {
    expect(follow('@book{a,n = "|{A} b"}', "@book{a,n = {{A} b}}")).toBe("@book{a,n = {|{A} b}}");
    expect(follow('@book{a,n = "( |)",x=1}', "@book{a,n = {new},x=1}")).toMatch(/^@book\{a,n = \{(?:\|new|new\|)\},x=1\}$/);
    expect(follow('@book{a,n = "{A} b|"}', "@book{a,\n n = {{A} b},\n x=1}")).toBe("@book{a,\n n = {{A} b|},\n x=1}");
  });

  it("stays in the value when all of it is new", () => {
    const after = '@book{a,\n  year = ","\n}\n';
    const found = fieldFinder('@book{a,year = "{\\"} title = 100 year=2024"}\n', after).cursor(26);
    const value = after.indexOf('","') + 1;
    expect([value, value + 1]).toContain(found?.position);
  });

  it("tells keys with different case apart, but not types and field names", () => {
    const [a, b] = ["@book{a,year=20|24}\n", "@book{A,year=2024}\n"];
    expect(follow(a + b, b + a.replace("|", ""))).toBe(b + a);
    expect(follow(a, "@Book{a,Year=2024}\n")).toBe("@Book{a,Year=20|24}\n");
  });

  it("finds an entry with a new type by its key", () => {
    expect(follow("@misc{a,x=|1}\n@book{b,x=1}\n", "@book{b,x=1}\n@book{a,x=1}\n")).toBe("@book{b,x=1}\n@book{a,x=|1}\n");
    expect(follow("@misc{a,x=1}\n@book{a,x=|1}\n", "@book{a,x=1}\n@misc{a,x=1}\n")).toBe("@book{a,x=|1}\n@misc{a,x=1}\n");
    expect(follow("@string{a = {|1}}\n@book{a,x=1}\n", "@book{a,x=1}\n@string{a = {1}}\n")).toBe("@book{a,x=1}\n@string{a = {|1}}\n");
  });

  it.each([
    ["a field", "@book{a,\n% year={2020},\n year={20|24}\n}"],
    ["a bracket", "@book{a,\n% }\n year={20|24}\n}"],
    ["a comment before the key", "@book{% @book{a, x\n a, year={20|24}\n}"],
    ["an entry", "% @book{a,\n%  year={2024}\n% }\n@book{a,\n year={20|24}\n}"],
    ["an entry in a comment block", "@comment{\n@book{a,\n year={2024}\n}\n}\n@book{a,\n year={20|24}\n}"],
  ])("skips %s that is commented out", (_name, after) => {
    expect(follow("@book{a,\n year={20|24}\n}", after.replace("|", ""))).toBe(after);
  });

  it("does not take a percent sign in a value for a comment", () => {
    const [before, after] = ["@book{a,x={5 % of},y={20|24}}", '@book{a,z=1,x="5 % of",y={20|24}}'];
    expect(follow(before, after.replace("|", ""))).toBe(after);
  });

  it("does not take a mention in a wrapped value for an entry", () => {
    const note = "note={See\n@smith (2020), and\n @jones(2021)}";
    const before = `@book{a,${note},year={|2024}}\n@book{b,year={2024}}`;
    const after = `@book{a,year={|2024}}\n@book{b,${note},year={2024}}`;
    expect(follow(before, after.replace("|", ""))).toBe(after);
    // An entry without a closing bracket still ends where the next one starts.
    expect(follow("@book{a,x={1\n@book{b,y=|1}", "@book{c}\n@book{a,x={1\n@book{b,y=1}")).toBe("@book{c}\n@book{a,x={1\n@book{b,y=|1}");
  });

  it("knows an entry with a comment in front of its bracket", () => {
    const [a, b] = ["@book % {sources\n{a,\n year={20|24}\n}\n", "@book % {sources\n{b,\n year={2024}\n}\n"];
    expect(follow(a + b, b + a.replace("|", ""))).toBe(b + a);
  });

  it("stays in a comment inside an entry", () => {
    const entry = (key: string, field = "") => `@book{${key},\n title={A},\n${field} % year={2024}\n year={2025}\n}\n`;
    const [before, after] = [entry("a") + entry("b"), entry("b") + entry("a", " author={Dan},\n")];
    const place = after.lastIndexOf("2024");
    expect(follow(before.replace("2024", "|2024"), after)).toBe(`${after.slice(0, place)}|${after.slice(place)}`);
  });

  it("follows the whole old value if it is still there once", () => {
    expect(follow("@book{a,x={Jo|hn Smith}}", "@book{a,x={John Brown and John Smith}}")).toBe("@book{a,x={John Brown and Jo|hn Smith}}");
    expect(follow("@book{a,x={中国|文学史}}", "@book{a,x={新编中国文学史纲要}}")).toBe("@book{a,x={新编中国|文学史纲要}}");
    expect(follow("@book{a,x={中国|文学史}}", "@book{a,x={新编中国现代文学史}}")).toBe("@book{a,x={新编中国|现代文学史}}");
  });

  it("keeps the indentation with its field", () => {
    expect(follow("@book{a,\n | x={1},\n  y={2},\n}", "@book{a,\n  y={2},\n  x={1},\n}")).toBe("@book{a,\n  y={2},\n | x={1},\n}");
  });

  it("knows a field with a comment in front of the equals sign", () => {
    const entry = (extra: string) => `@book{a,\n x={A},\n${extra} year % a=b\n ={20|24},\n month % c\n = 5\n}`;
    expect(follow(entry(""), entry(" y={B},\n").replace("|", ""))).toBe(entry(" y={B},\n"));
    expect(follow("@book{a,m % a=b\n = 1|2 % c\n}", "@book{a,z=1,m={12}}")).toBe("@book{a,z=1,m={1|2}}");
  });

  it("is fast with many percent signs in one line", () => {
    const text = `@book{a,url={${"%20".repeat(30000)}}}\n`;
    const start = performance.now();
    fieldFinder(text, `${text}@book{b}`).cursor(20);
    expect(performance.now() - start).toBeLessThan(300);
  });

  it("tells keys with equals signs apart", () => {
    const [a, b] = ["@book{ref?id=1,year={20|24}}\n", "@book{ref?id=2,year={2024}}\n"];
    expect(follow(a + b, b + a.replace("|", ""))).toBe(b + a);
    expect(follow('@string{a="x|"}\n@string{b="x"}\n', '@string{b="x"}\n@string{a = "x"}\n')).toBe('@string{b="x"}\n@string{a = "x|"}\n');
  });

  it("knows all characters of field names", () => {
    expect(follow("@book{a,author+an={1=|x},editor+an={1=x}}", "@book{a,editor+an={1=x},author+an={1=x}}")).toBe(
      "@book{a,editor+an={1=x},author+an={1=|x}}",
    );
    expect(follow("@book{a,x.é:1=|5,y.é:1=5}", "@book{a,y.é:1=5,x.é:1=5}")).toBe("@book{a,y.é:1=5,x.é:1=|5}");
  });

  it("follows the new value if it is a part of the old one", () => {
    expect(follow("@book{a,x={Smith, John and Smith, |Jane}}", "@book{a,x={Smith, Jane}}")).toBe("@book{a,x={Smith, |Jane}}");
    expect(follow("@book{a,x={Smith, John and Sm|ith, Jane}}", "@book{a,x={Smith, Jane}}")).toBe("@book{a,x={Sm|ith, Jane}}");
  });

  it("finds a comment again when its indentation changes", () => {
    expect(follow("@book{a,\n    % o|ne\n x=1}", "@book{a,y=1,\n % one\n x=1}")).toBe("@book{a,y=1,\n % o|ne\n x=1}");
    expect(follow("@book{a}\n |   % one\n", "@book{b}\n@book{a}\n % one\n")).toBe("@book{b}\n@book{a}\n| % one\n");
  });

  it("stays in a comment between entries", () => {
    const [a, b, c] = ["@book{a,x={A}}\n", "@book{b,x={B}}\n", "@book{c,x={C}}\n"];
    expect(follow(`${a}% work| on b\n${b}`, `${a}${c}% work on b\n${b}`)).toBe(`${a}${c}% work| on b\n${b}`);
    expect(follow(`${a}% work on b|\n${b}`, `% work on b\n${b}${a}`)).toBe(`% work on b|\n${b}${a}`);
    expect(follow(`% to|p\n${a}`, `${b}% top\n${a}`)).toBe(`${b}% to|p\n${a}`);
  });

  it("stays in its part of a joined value", () => {
    expect(follow("@book{a,month=j|an}", "@book{a,month=jan # {--} # feb}")).toBe("@book{a,month=j|an # {--} # feb}");
    expect(follow('@book{a,month=jan # "--" # f|eb}', '@book{a,\n month = jan # "--" # feb\n}')).toBe('@book{a,\n month = jan # "--" # f|eb\n}');
  });

  it("stays in a number that gets braces or loses them", () => {
    expect(follow("@book{a,year=20|24}", "@book{a,year={2025}}")).toBe("@book{a,year={20|25}}");
    expect(follow("@book{a,year={20|24}, % \"new\"\n x=1}", "@book{a,\n year = 2025,\n x=1}")).toBe("@book{a,\n year = 20|25,\n x=1}");
  });

  it("stays in the entry if the field is gone", () => {
    const [before, after] = ["@book{a,\n year={2024}\n}\n", "@book{a,\n date={2024}\n}\n@book{b,\n year={2024}\n}\n"];
    const found = fieldFinder(before, after).cursor(before.indexOf("2024"));
    expect(found?.isSameField).toBe(false);
    expect(found?.position).toBeLessThan(after.indexOf("@book{b"));
  });

  it("does not go behind the entry if the field is gone", () => {
    const after = "@misc{a,date = {2025},year = {2023}}\n% @book{b,\n%  n = {1}\n% }\n";
    const found = fieldFinder("@misc{a,\n  title = 2025,\n  year = 2023\n}\n", after).cursor(20);
    expect(found?.position).toBeLessThanOrEqual(after.indexOf("}\n%"));
  });

  it("knows the text above the first entry", () => {
    expect(follow("some| text\n@book{a}", "some text\n@book{z}\n@book{a}")).toBe("some| text\n@book{z}\n@book{a}");
  });

  it("finds it when the field itself changed", () => {
    expect(follow("@book{a,\n title={Old| name}\n}", "@book{z}\n@book{a,\n title = {Old new name}\n}")).toBe(
      "@book{z}\n@book{a,\n title = {Old| new name}\n}",
    );
  });

  it.each([
    ["the key occurs more often now", "@book{a,\n x=|1}", "@book{a,\n x=1}\n@book{a,\n x=2}"],
    ["the entry is gone", "@book{a,\n x=|1}", "@book{b,\n x=1}"],
    ["the field is gone", "@book{a,\n x=|1}", "@book{a,\n y=1}"],
  ])("gives up if %s", (_name, before, after) => {
    expect(follow(before, after)).toBeNull();
  });
});
