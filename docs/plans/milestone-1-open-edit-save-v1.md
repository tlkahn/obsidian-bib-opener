# Milestone 1: lossless open, edit and save

Issue: #1. Branch: `milestone-1-open-edit-save`, from `main`.

## Context

Obsidian does not open `.bib` files. This milestone adds a working editor tab for them. Highlighting comes in milestone 2.

## What the issue and spec get wrong or miss

Probed in an isolated Obsidian 1.12.7:

- The spec says Obsidian does not call `clear()`. It does, when a tab closes or switches file with unsaved edits, right after it has taken the text. The spec gets corrected here.
- Obsidian already merges an external change into unsaved edits (three-way), flushes pending edits on file switch and on close, and updates a second pane. The plugin must not add its own logic for these. It only has to return the exact text and must not report programmatic updates as user edits.
- A full `\r\n` separator in CodeMirror breaks pasting LF text (the pasted lines are not split). So CRLF files are edited as LF and converted back when saved. Only files with mixed or lone CR line breaks use a fixed `\n` separator, which keeps every `\r` as a character.

## Design

| File | Role |
| --- | --- |
| `src/main.ts` | Registers the view and the extension, shows a notice on a clash |
| `src/view.ts` | `BibView extends TextFileView`, thin adapter without logic of its own |
| `src/editor/bib-editor.ts` | `BibEditor`: owns the CodeMirror view. `load`, `update`, `getText`, `goToLine`, `destroy`. No Obsidian import, so it is unit tested directly |
| `src/editor/line-endings.ts` | `detectLineEnding`, pure |
| `src/editor/text-change.ts` | `minimalChange(old, new)`, pure. Keeps cursor and undo history when Obsidian pushes external text |

## Tests in TDD order

1. `detectLineEnding`: LF, CRLF, mixed, lone CR, no line break
2. `minimalChange`: equal texts, insert, delete, replace, repeated characters
3. `BibEditor` returns loaded text byte for byte, for every line ending kind
4. An edit to a CRLF file saves CRLF everywhere, including inserted lines
5. An edit to a mixed file changes only the edited place
6. A user edit calls `onChange`; `load` and `update` do not
7. Undo after `load` does not bring back the previous file
8. `update` keeps the cursor and the user's own undo steps, and undo does not revert the external change
9. `update` that switches the line ending kind stays lossless
10. `goToLine` moves the cursor and clamps out-of-range lines
11. Plugin: registers the view and extension; on a clash, shows a notice and still loads

## End-to-end check

`npm run e2e` starts the installed Obsidian with its own profile and a temporary vault, and drives it through the debug port. It never touches a real vault or a running Obsidian. Cases: open without writing, type and autosave, CRLF, dirty external change, file switch, tab close, search shortcut, link with line, extension clash. Local only, not in CI.

## Decisions

- `minAppVersion` is 1.12.0, because only 1.12.7 is tested. It can be lowered once someone tests older versions.
- TypeScript 5, ESLint 9 and `eslint-plugin-obsidianmd`, as in the official sample plugin. TypeScript 7 is not supported by `typescript-eslint` yet.
- The `obsidian` typings are pinned to 1.12, so newer API cannot be used by accident.

## Not tested

Mobile, Windows, Linux, Obsidian Sync, files over 1 MB (milestone 2).

## Commits

1. `docs: correct platform facts, add milestone 1 plan`
2. `build: scaffold plugin with lint, tests and CI`
3. `feat: lossless BibTeX editor core`
4. `feat: open .bib files in an editor view`
5. `test: end-to-end check in an isolated Obsidian`

After verification: push, open the PR against `main`, run the Pi review loop, reply in threads, update the issue. No merge.
