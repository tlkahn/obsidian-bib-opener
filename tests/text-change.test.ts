import { describe, expect, it } from "vitest";
import { lineChanges, minimalChange } from "../src/editor/text-change";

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

  it("gives up when the texts have too little in common", () => {
    const lines = (word: string, n: number) => Array.from({ length: n }, (_, i) => `${word}${i}\n`).join("");
    expect(lineChanges(lines("a", 501), lines("b", 500))).toBeNull();
    expect(lineChanges(lines("a", 500), lines("b", 500))).not.toBeNull();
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
