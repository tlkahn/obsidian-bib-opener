# Bib Opener

Open, read and edit BibTeX (`.bib`) files directly inside Obsidian, in a normal tab, without an external editor. The file on disk stays plain BibTeX: the plugin never reformats, sorts or rewrites anything the user did not type.

## Principles

- **Lossless first.** Opening a file never changes it. Editing changes only what was edited. Line endings are kept.
- **Native feel.** The view uses Obsidian's own `TextFileView` (autosave, external change handling, tab state) and the CodeMirror 6 modules that Obsidian already ships. Colours come from Obsidian CSS variables, so every theme works.
- **Small.** No runtime dependencies in the bundle, no network access, no telemetry.
- **Mobile compatible.** No Node or Electron API in the plugin code.

## Verified platform facts

Checked against Obsidian 1.12.7 in an isolated instance on 2026-12-28.

| Fact | Consequence |
| --- | --- |
| `registerExtensions(["bib"], ...)` throws when another plugin has already claimed the extension | Must be caught and explained to the user, not crash `onload` |
| `setViewData(data, clear)` receives raw text with CRLF intact; CodeMirror normalises line breaks to LF by default | The line separator must be detected and restored |
| Obsidian strips a UTF-8 BOM before the plugin sees the text | A BOM is lost on the first save. Accepted, and documented |
| On a file switch Obsidian calls `setViewData(data, true)`. It calls `clear()` only when the old file had unsaved edits, right after taking the text | Undo history must be reset in `setViewData`, or undo could write one file's content into another |
| Obsidian merges external changes into unsaved edits, and flushes pending edits on file switch and tab close | The plugin relies on this and adds no save logic of its own |
| Link and search navigation arrives through `setEphemeralState`, for example `{line: 2}` or `{focus: true}` | Opening at a line can use the standard mechanism |

## Milestones

### Milestone 1: Lossless open, edit and save

Plugin scaffold plus a working `.bib` editor view. Usable by itself.

- [ ] Project scaffold: TypeScript, esbuild, vitest, lint, CI
- [ ] `.bib` files open in an editor view from the file explorer, quick switcher and links
- [ ] Edits are saved through `TextFileView`; opening alone never writes
- [ ] LF, CRLF and mixed line endings survive an edit
- [ ] Undo history does not cross files; external changes appear in the open view
- [ ] A clash with another plugin over `.bib` produces a notice, not a crash
- [ ] End-to-end check in a real, isolated Obsidian instance

### Milestone 2: BibTeX highlighting and editing aids

Depends on Milestone 1.

- [ ] Tokenizer for entry types, keys, field names, strings, numbers, macros, `@string`, `@preamble`, `@comment` and text outside entries
- [ ] Theme-aware colours in light and dark mode
- [ ] Bracket matching and closing
- [ ] Folding per entry
- [ ] Stays responsive on a 1 MB file

### Milestone 3: Entry navigation

Depends on Milestone 2.

- [ ] Fault-tolerant entry scanner that returns key, type, title, author, year and position
- [ ] Command "Go to entry" with fuzzy search over key, title, author and year
- [ ] Command "Copy citation" for the entry at the cursor, as pandoc `[@key]`
- [ ] Opening at a line through ephemeral state, so that other plugins can link to an entry

### Milestone 4: Release readiness

Depends on Milestone 3.

- [ ] Settings: line wrapping and line numbers
- [ ] User documentation, including limits and conflicts with other plugins
- [ ] Release workflow that attaches `main.js`, `manifest.json` and `styles.css` to a tagged release
- [ ] Manifest and version checks that match the Obsidian community plugin rules

## Out of scope

- Reference management: import, DOI lookup, deduplication, Zotero sync
- Citation rendering in notes (turboref and others do this)
- Formatting or sorting `.bib` files
- Full BibTeX or BibLaTeX validation
- Submission to the community plugin directory, which is the owner's decision
