import { describe, expect, it } from "vitest";
import { readLineBreaks } from "../src/editor/line-breaks";

describe("readLineBreaks", () => {
  it.each([
    ["", "", "\n", 0],
    ["a\nb\n", "a\nb\n", "\n", 0],
    ["a\r\nb\r\n", "a\nb\n", "\r\n", 0],
    ["a\rb\r", "a\nb\n", "\r", 0],
    ["a\r\nb\nc\r\n", "a\nb\nc\n", "\r\n", 1],
    ["a\nb\r\n", "a\nb\n", "\n", 1],
    ["\r\r\n\n", "\n\n\n", "\n", 2],
  ])("reads %j", (content, text, common, others) => {
    const result = readLineBreaks(content);
    expect(result.text).toBe(text);
    expect(result.breaks.common).toBe(common);
    expect(result.breaks.others.size).toBe(others);
  });
});
