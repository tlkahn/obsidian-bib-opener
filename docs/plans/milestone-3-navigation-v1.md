# Milestone 3: entry navigation

Issue: #3. Branch: `milestone-3-navigation`, from `milestone-2-highlighting` (PR #7, not merged yet).

## Context

A bibliography can have hundreds of entries. This milestone adds ways to reach one of them and to cite it.

## What the issue gets wrong or misses

- Opening at a line works since milestone 1. What was missing is a link to an entry. Obsidian passes the part after `#` to any view, checked in an isolated 1.12.7. So `[[refs.bib#knuth1984]]` can jump to the entry. **This is a small addition to the scope.**
- `[@key]` is not always valid pandoc. A key with unusual characters needs `[@{key}]`.

## Design

| File | Role |
| --- | --- |
| `src/bib/entries.ts` | `readEntries(text)`: runs the tokenizer from milestone 2 and collects key, type, title, author, year, first and last line. Same recovery rules as the colours, no second parser |
| `src/bib/citation.ts` | `pandocCitation(key)` |
| `src/entry-modal.ts` | `FuzzySuggestModal` over the entries |
| `src/view.ts` | `goToEntry(key)`, `entryAtCursor()`, link part in `setEphemeralState` |
| `src/main.ts` | Two commands, available only in a `.bib` view, without default hotkeys |

## Tests in TDD order

1. `readEntries`: fields, `year` or `date`, `author` or `editor`, joined values, nested braces, quotes, case of names
2. Skips `@string`, `@preamble`, `@comment` and text. Entries with an open brace do not hide the next one
3. `pandocCitation`: plain keys, keys with inner punctuation, keys that need braces
4. View: entry at the cursor, between entries, link part with and without a match
5. Commands: only offered in a `.bib` view. Copying writes the citation and shows a notice. No entry at the cursor gives a notice
6. End to end: search and jump, copy, `[[refs.bib#key]]`, entry list of a 1 MB file

## Decisions

- Titles are shown without braces. LaTeX accents such as `\"u` stay as they are, and search does not find them as `ü`. Decoding them is a feature of its own.
- With duplicate keys, a link goes to the first one, as BibTeX does.
- A link to an unknown key opens the file and shows a notice.

## Commits

1. `docs: add milestone 3 plan`
2. `feat: read entries from BibTeX text`
3. `feat: go to entry, copy citation, and link to an entry`
4. `test: entry navigation end to end`

Then push, open a PR against `milestone-2-highlighting`, run the Pi review loop. No merge.
