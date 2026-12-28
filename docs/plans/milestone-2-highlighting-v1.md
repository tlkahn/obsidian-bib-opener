# Milestone 2: BibTeX highlighting and editing aids

Issue: #2. Branch: `milestone-2-highlighting`, from `milestone-1-open-edit-save` (PR #6, not merged yet).

## Context

Milestone 1 shows `.bib` files as plain text. This milestone adds syntax colours, bracket help and folding.

## What the issue gets wrong or misses

- "Bracket closing" must leave out the double quote. In BibTeX `\"o` is an umlaut, and an automatic second quote would damage it.
- While someone types, a brace is often open. A strict tokenizer would then colour the whole rest of the file as one string. It has to recover at the next entry.
- Most of the theme colours are already in milestone 1. Only syntax colours are left.

## Design

| File | Role |
| --- | --- |
| `src/editor/bibtex-language.ts` | `StreamLanguage` tokenizer. Line based, so it is incremental and works on broken input |
| `src/editor/bibtex-folding.ts` | `foldService`: folds from the end of an entry's first line to its closing bracket |
| `src/editor/theme.ts` | Adds a `HighlightStyle` that uses Obsidian's `--code-*` variables |

A `StreamLanguage` is used instead of a Lezer grammar: no generator step, small, and tolerant of errors. The cost is that there is no syntax tree with fields, which nothing here needs.

## Tests in TDD order

1. Entry type, key, field names, `=`, `,`, braces
2. Values: braced, nested, multi-line, quoted with braces inside, numbers, macros, `#`
3. Parentheses as entry delimiters
4. `@string`, `@preamble`, `@comment`, case-insensitive
5. Text outside entries, and `%` lines between fields, are comments. `%` and `@` inside a value are not
6. Recovery: an entry with an open brace does not swallow the next entry
7. Folding: normal entry, nested braces, one-line entry (no fold), unclosed entry (stops before the next entry)
8. Typing `{` closes it, typing `"` does not
9. End to end: colours come from the theme variables; a 1 MB file opens and takes typed text without long pauses

## Decisions

- `@comment{...}` is a comment up to its closing brace, as Biber does. Classic BibTeX only skips the word itself.
- An entry that starts at the beginning of a line, such as `@book{key,`, always ends an unclosed one. A value that contains such a line is coloured wrongly. This is rare, and only colours are affected.

## Not tested

Colours in community themes. Mobile.

## Commits

1. `docs: add milestone 2 plan`
2. `feat: BibTeX syntax highlighting`
3. `feat: fold entries, match and close brackets`
4. `test: highlighting and large files end to end`

Then push, open a PR against `milestone-1-open-edit-save`, run the Pi review loop. No merge.
