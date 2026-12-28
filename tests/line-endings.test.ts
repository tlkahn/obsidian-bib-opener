import { describe, expect, it } from "vitest";
import { detectLineEnding } from "../src/editor/line-endings";

describe("detectLineEnding", () => {
  it.each([
    ["", "lf"],
    ["one line", "lf"],
    ["a\nb\n", "lf"],
    ["a\r\nb\r\n", "crlf"],
    ["a\r\nb\n", "mixed"],
    ["a\nb\r\n", "mixed"],
    ["a\rb\r", "mixed"],
    ["a\r\nb\rc\r\n", "mixed"],
    ["a\nb\rc", "mixed"],
  ])("classifies %j as %s", (text, expected) => {
    expect(detectLineEnding(text)).toBe(expected);
  });
});
