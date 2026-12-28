import { StringStream } from "@codemirror/language";
import { startState, token, type Mode } from "../editor/bibtex-language";

export interface BibEntry {
  key: string;
  /** Lower case, without "@". */
  type: string;
  title: string;
  author: string;
  year: string;
  /** Zero-based. */
  firstLine: number;
  lastLine: number;
  /** Counts entries with the same key: 0 for the first one. */
  occurrence: number;
}

interface OpenEntry {
  key: string;
  type: string;
  firstLine: number;
  fields: Map<string, string>;
}

/** All entries with a key, in the order of the text. Uses the tokenizer that also colours the editor. */
export function readEntries(text: string): BibEntry[] {
  const entries: BibEntry[] = [];
  const state = startState();
  let entry: OpenEntry | null = null;
  let field = "";

  const occurrences = new Map<string, number>();
  const finish = (lastLine: number) => {
    if (entry?.key) {
      const occurrence = occurrences.get(entry.key) ?? 0;
      occurrences.set(entry.key, occurrence + 1);
      entries.push(toBibEntry(entry, lastLine, occurrence));
    }
    entry = null;
  };

  const lines = text.split("\n");
  lines.forEach((line, lineNumber) => {
    const stream = new StringStream(line, 4, 2);
    const inText = () => state.mode === "braced" || state.mode === "quoted";
    if (entry && inText()) append(entry, field, " ");
    while (!stream.eol()) {
      stream.start = stream.pos;
      const before = state.mode;
      const style = token(stream, state);
      const part = stream.current();
      if (style === "keyword" || (style === "comment" && state.mode === "open")) {
        // Still open here means that its closing bracket is missing.
        finish(lineNumber - 1);
        entry = { key: "", type: state.type, firstLine: lineNumber, fields: new Map() };
        field = "";
      } else if (entry) {
        if (style === "labelName") entry.key += entry.key ? ` ${part}` : part;
        else if (style === "propertyName") field = part.toLowerCase();
        else if (style === "string") append(entry, field, withoutQuotes(part, before, state.mode));
        else if (style === "number" || style === "variableName") append(entry, field, part);
        else if (style === null && inText()) append(entry, field, part);
        // Leading space has no style. It can also be "outside", right before the next entry.
        if (style !== null && state.mode === "outside") finish(lineNumber);
      }
    }
  });
  finish(lines.length - 1);
  return entries;
}

/** Removes the quotes that delimit a value. Quotes inside braces belong to the text. */
function withoutQuotes(part: string, before: Mode, after: Mode): string {
  const starts = before === "value" && part.startsWith('"');
  const ends = (starts || before === "quoted") && after === "value";
  return part.slice(starts ? 1 : 0, ends ? -1 : undefined);
}

function append(entry: OpenEntry, field: string, part: string): void {
  entry.fields.set(field, (entry.fields.get(field) ?? "") + part);
}

function toBibEntry({ key, type, firstLine, fields }: OpenEntry, lastLine: number, occurrence: number): BibEntry {
  const read = (name: string) => clean(fields.get(name) ?? "");
  return {
    key,
    type,
    title: read("title"),
    author: read("author") || read("editor"),
    year: read("year") || (/^\d{4}/.exec(read("date"))?.[0] ?? ""),
    firstLine,
    lastLine,
    occurrence,
  };
}

/** For display and search only. */
function clean(value: string): string {
  return value.replace(/[{}]/g, "").replace(/\s+/g, " ").trim();
}
