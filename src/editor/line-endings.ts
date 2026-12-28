/** "mixed" also covers lone CR, which CodeMirror would otherwise turn into a line break. */
export type LineEnding = "lf" | "crlf" | "mixed";

export function detectLineEnding(text: string): LineEnding {
  if (!text.includes("\r")) return "lf";
  // No lookbehind: iOS before 16.4 does not support it.
  const loneCrOrLf = /\r(?!\n)|(?:^|[^\r])\n/;
  return loneCrOrLf.test(text) ? "mixed" : "crlf";
}
