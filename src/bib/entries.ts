import { StringStream } from "@codemirror/language";
import { startState, token } from "../editor/bibtex-language";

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

  const finish = (lastLine: number) => {
    if (entry?.key) entries.push(toBibEntry(entry, lastLine));
    entry = null;
  };

  const lines = text.split("\n");
  lines.forEach((line, lineNumber) => {
    const stream = new StringStream(line, 4, 2);
    const inText = () => state.mode === "braced" || state.mode === "quoted";
    if (entry && inText()) append(entry, field, " ");
    while (!stream.eol()) {
      stream.start = stream.pos;
      const style = token(stream, state);
      const part = stream.current();
      if (style === "keyword") {
        // Still open here means that its closing bracket is missing.
        finish(lineNumber - 1);
        entry = { key: "", type: state.type, firstLine: lineNumber, fields: new Map() };
        field = "";
      } else if (entry) {
        if (style === "labelName") entry.key += entry.key ? ` ${part}` : part;
        else if (style === "propertyName") field = part.toLowerCase();
        else if (style === "string" || style === "number" || style === "variableName") append(entry, field, part);
        else if (style === null && inText()) append(entry, field, part);
        if (state.mode === "outside") finish(lineNumber);
      }
    }
  });
  finish(lines.length - 1);
  return entries;
}

function append(entry: OpenEntry, field: string, part: string): void {
  entry.fields.set(field, (entry.fields.get(field) ?? "") + part);
}

function toBibEntry({ key, type, firstLine, fields }: OpenEntry, lastLine: number): BibEntry {
  const read = (name: string) => clean(fields.get(name) ?? "");
  return {
    key,
    type,
    title: read("title"),
    author: read("author") || read("editor"),
    year: read("year") || (/^\d{4}/.exec(read("date"))?.[0] ?? ""),
    firstLine,
    lastLine,
  };
}

/** For display and search only. */
function clean(value: string): string {
  return value.replace(/[{}"]/g, "").replace(/\s+/g, " ").trim();
}
