import { describe, expect, it } from "vitest";
import { minimalChange } from "../src/editor/text-change";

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
