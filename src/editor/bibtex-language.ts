import { StreamLanguage, type StringStream } from "@codemirror/language";

type Mode =
  | "outside" // between entries, where BibTeX ignores everything
  | "open" // after "@type", before the opening bracket
  | "key"
  | "field" // before a field name
  | "value" // after "=", between the parts of a value
  | "braced" // inside {...}
  | "quoted" // inside "..."
  | "comment"; // inside @comment{...}

export interface State {
  mode: Mode;
  /** Lower case, without "@". */
  type: string;
  /** The bracket that ends the entry. */
  close: string;
  /** Open braces in the current value or comment. */
  depth: number;
}

const ENTRY = /^@\w+\s*[{(]/;

export const startState = (): State => ({ mode: "outside", type: "", close: "}", depth: 0 });

export function token(stream: StringStream, state: State): string | null {
  // While someone types, the entry above is often not closed. Do not let it swallow the rest of the file.
  if (stream.sol() && state.mode !== "comment" && stream.match(ENTRY, false)) state.mode = "outside";
  if (stream.eatSpace()) return null;

  switch (state.mode) {
    case "outside":
      return outside(stream, state);
    case "open":
      return open(stream, state);
    case "key":
      if (stream.match(state.close === ")" ? /^[^\s,)]+/ : /^[^\s,}]+/)) return "labelName";
      return separator(stream, state);
    case "field":
      if (stream.match(/^[^\s=,{}()"#%]+/)) return "propertyName";
      return separator(stream, state);
    case "value":
      return value(stream, state);
    case "braced":
    case "comment":
      return balanced(stream, state);
    case "quoted":
      return quoted(stream, state);
  }
}

function outside(stream: StringStream, state: State): string {
  if (stream.match(/^@comment\b/i)) {
    if (stream.match(/^\s*\{/)) {
      state.mode = "comment";
      state.depth = 1;
      return balanced(stream, state);
    }
    stream.skipToEnd();
    return "comment";
  }
  const startsLine = stream.string.slice(0, stream.pos).trim() === "";
  if (stream.match(ENTRY, false) || (startsLine && stream.match(/^@\w+\s*$/, false))) {
    stream.next();
    stream.eatWhile(/\w/);
    state.type = stream.current().slice(1).toLowerCase();
    state.mode = "open";
    return "keyword";
  }
  stream.next();
  while (!stream.eol() && !stream.match(ENTRY, false)) stream.next();
  return "comment";
}

function open(stream: StringStream, state: State): string {
  const bracket = stream.eat(/[{(]/);
  if (!bracket) {
    state.mode = "outside";
    return outside(stream, state);
  }
  state.close = bracket === "{" ? "}" : ")";
  state.mode = state.type === "string" ? "field" : state.type === "preamble" ? "value" : "key";
  return "punctuation";
}

/** The characters between keys, names and values. */
function separator(stream: StringStream, state: State): string | null {
  if (stream.peek() === "%") {
    stream.skipToEnd();
    return "comment";
  }
  const char = stream.next();
  if (char === state.close) state.mode = "outside";
  else if (char === ",") state.mode = "field";
  else if (char === "=") state.mode = "value";
  else if (char !== "#") return null;
  return "punctuation";
}

function value(stream: StringStream, state: State): string | null {
  if (stream.eat("{")) {
    state.mode = "braced";
    state.depth = 1;
    return balanced(stream, state);
  }
  if (stream.eat('"')) {
    state.mode = "quoted";
    state.depth = 0;
    return quoted(stream, state);
  }
  if (stream.match(/^\d+(?=[\s,#})]|$)/)) return "number";
  if (stream.match(/^[^\s=,{}()"#%]+/)) return "variableName";
  return separator(stream, state);
}

/** Runs to the brace that closes the value or comment, or to the end of the line. */
function balanced(stream: StringStream, state: State): string {
  const style = state.mode === "comment" ? "comment" : "string";
  let char: string | void;
  while ((char = stream.next())) {
    if (char === "{") state.depth++;
    else if (char === "}" && --state.depth === 0) {
      state.mode = state.mode === "comment" ? "outside" : "value";
      break;
    }
  }
  return style;
}

/** A quote only ends the value outside of braces, so {\"o} is safe. */
function quoted(stream: StringStream, state: State): string {
  let char: string | void;
  while ((char = stream.next())) {
    if (char === "{") state.depth++;
    else if (char === "}") state.depth = Math.max(0, state.depth - 1);
    else if (char === '"' && state.depth === 0) {
      state.mode = "value";
      break;
    }
  }
  return "string";
}

export const bibtexLanguage = StreamLanguage.define<State>({
  name: "bibtex",
  startState,
  copyState: (state) => ({ ...state }),
  token,
  languageData: {
    // No quotes: closing them by itself would damage \"o.
    closeBrackets: { brackets: ["{", "("] },
  },
});
