import { StreamLanguage, type StringStream } from "@codemirror/language";

export type Mode =
  | "outside" // between entries, where BibTeX ignores everything
  | "open" // after "@type", before the opening bracket
  | "key"
  | "field" // before a field name
  | "value" // after "=", between the parts of a value
  | "braced" // inside {...}
  | "quoted" // inside "..."
  | "comment"; // inside @comment{...} or @comment(...)

export interface State {
  mode: Mode;
  /** Lower case, without "@". */
  type: string;
  /** The bracket that ends the entry or comment. */
  close: string;
  /** Open braces in the current value, or open brackets of its own kind in a comment. */
  depth: number;
}

/** The bracket can follow on the next line. */
const PENDING_ENTRY = /^@[\p{L}\p{M}\p{N}_-]+\s*(?:%|$)/u;

const ENTRY = /^@[\p{L}\p{M}\p{N}_-]+\s*[{(]/u;

/**
 * A line that starts a new entry even if the one above is still open. Wrapped values contain lines such as
 * "@smith (2020) shows". So with "(" or leading space, a key with "," or "=" has to follow. "@comment" needs a
 * "{", because everything after it would be hidden until its bracket closes.
 */
export const NEXT_ENTRY = /^(?!\s*@comment(?![\p{L}\p{M}\p{N}_-])\s*(?:[^{\s]|$))(?:@[\p{L}\p{M}\p{N}_-]+\s*(?:[{%]|$)|\s*@[\p{L}\p{M}\p{N}_-]+\s*[{(]\s*(?:[^\s,={}()"#%]+\s*(?:[,=]|$)|$))/iu;

export const startState = (): State => ({ mode: "outside", type: "", close: "}", depth: 0 });

export function token(stream: StringStream, state: State): string | null {
  // While someone types, the entry above is often not closed. Do not let it swallow the rest of the file.
  const inComment = state.mode === "comment" || (state.mode === "open" && state.type === "comment");
  if (stream.sol() && !inComment && stream.match(NEXT_ENTRY, false)) state.mode = "outside";
  if (stream.eatSpace()) return null;

  switch (state.mode) {
    case "outside":
      return outside(stream, state);
    case "open":
      return open(stream, state);
    case "key":
      if (stream.match(state.close === ")" ? /^[^\s,)%]+/ : /^[^\s,}%]+/)) return "labelName";
      return separator(stream, state);
    case "field":
      if (stream.match(/^[^\s=,{}()"#%]+/)) return "propertyName";
      return separator(stream, state);
    case "value":
      return value(stream, state);
    case "braced":
      return braced(stream, state);
    case "comment":
      return comment(stream, state);
    case "quoted":
      return quoted(stream, state);
  }
}

/** Whether the token that was just read starts an entry or a comment block: "@type", without the bracket. */
export const startsEntry = (stream: StringStream, state: State): boolean =>
  state.mode === "open" && stream.current().startsWith("@");

function outside(stream: StringStream, state: State): string {
  // As in pandoc and Biber. Classic BibTeX would read an entry after "%".
  if (stream.peek() === "%") {
    stream.skipToEnd();
    return "comment";
  }
  if (stream.match(/^@comment(?![\p{L}\p{M}\p{N}_-])/iu)) {
    // The bracket may follow on the next line. Any other text makes it a comment of one line.
    if (stream.match(/^\s*(?:[{(%]|$)/, false)) {
      state.type = "comment";
      state.mode = "open";
    } else {
      stream.skipToEnd();
    }
    return "comment";
  }
  if (stream.match(ENTRY, false) || stream.match(PENDING_ENTRY, false)) {
    stream.match(/^@[\p{L}\p{M}\p{N}_-]+/u);
    state.type = stream.current().slice(1).toLowerCase();
    state.mode = "open";
    return "keyword";
  }
  stream.next();
  const startsBlock = () => stream.match(ENTRY, false) || stream.match(PENDING_ENTRY, false);
  while (!stream.eol() && stream.peek() !== "%" && !startsBlock()) stream.next();
  return "comment";
}

function open(stream: StringStream, state: State): string {
  if (stream.peek() === "%") {
    stream.skipToEnd();
    return "comment";
  }
  const bracket = stream.eat(/[{(]/);
  if (!bracket) {
    state.mode = "outside";
    return outside(stream, state);
  }
  state.close = bracket === "{" ? "}" : ")";
  if (state.type === "comment") {
    state.mode = "comment";
    state.depth = 1;
    return comment(stream, state);
  }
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
    return braced(stream, state);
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

/** Runs to the brace that closes the value, or to the end of the line. */
function braced(stream: StringStream, state: State): string {
  if (skipToClosing(stream, state, "{", "}")) state.mode = "value";
  return "string";
}

function comment(stream: StringStream, state: State): string {
  if (skipToClosing(stream, state, state.close === "}" ? "{" : "(", state.close)) state.mode = "outside";
  return "comment";
}

function skipToClosing(stream: StringStream, state: State, open: string, close: string): boolean {
  let char: string | void;
  while ((char = stream.next())) {
    if (char === open) state.depth++;
    else if (char === close && --state.depth === 0) return true;
  }
  return false;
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
    closeBrackets: { brackets: ["{", "("], before: ")]}:;>," },
  },
});
