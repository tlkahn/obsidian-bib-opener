# Bib Opener

An Obsidian plugin that opens and edits BibTeX (`.bib`) files in a normal Obsidian tab, with colours, search and quick jumps to an entry. The file stays plain BibTeX: the plugin changes only what you type and keeps the line endings.

It works offline, sends nothing anywhere, and touches no other files.

## Use

Open a `.bib` file from the file explorer, the quick switcher or a link. Changes are saved by themselves, as in a note.

| To | Do this |
| --- | --- |
| Find an entry by key, title, author or year | Command "Go to entry" |
| Cite the entry at the cursor | Command "Copy citation for the entry at the cursor". It copies pandoc syntax, such as `[@knuth1984]` |
| Link to an entry from a note | `[[refs.bib#knuth1984]]` |
| Search and replace in the file | Cmd+F or Ctrl+F |
| Fold an entry | The arrow next to its first line |

The commands appear in the command palette while a `.bib` file is active. They have no default hotkeys.

## Settings

| Setting | Default |
| --- | --- |
| Wrap long lines | On |
| Line numbers | On |

## Installation

Needs Obsidian 1.12 or newer. The plugin is not in the community directory.

1. Download `main.js`, `manifest.json` and `styles.css` from a release, or build them (see [Development](#development)).
2. Put them into `<your vault>/.obsidian/plugins/bib-opener/`.
3. Restart Obsidian and turn on "Bib Opener" under Settings, Community plugins.

## Good to know

- Only one plugin can open `.bib` files. If another one already does, Bib Opener shows a notice. Turn the other plugin off, then turn Bib Opener off and on again. Plugins that only read `.bib` files, for example to show citations, are not affected.
- When sync, another program or a second pane changes the open file, the new content appears and undo starts fresh. An old undo step could otherwise end up in the wrong entry.
- Obsidian removes a UTF-8 byte order mark when it reads a file, so the mark is gone after the first edit.
- "Go to entry" shows LaTeX accents as they are written. Search for `G{\"o}del` with `G\"odel`, not with `Gödel`.
- With duplicate keys, a link goes to the first entry.
- The first press of a shortcut that moves, copies or deletes a line opens a folded entry. The next one acts on the line.
- Files cannot be dropped into the text.
- Bib Opener does not check, format or sort entries.

It is tested with Obsidian 1.12.7 on macOS. It uses nothing that is limited to the desktop, but nobody has tried it on a phone, Windows or Linux yet.

## Development

```bash
npm install
npm test         # unit tests
npm run lint
npm run build    # type check, then main.js
npm run e2e      # drives a real Obsidian with a temporary vault, macOS by default
```

`npm run e2e` starts its own Obsidian windows with a separate profile. It does not touch your vaults or a running Obsidian. Set `OBSIDIAN_PATH` if Obsidian is not in `/Applications`.

The design is described in the [spec](docs/spec/bib-opener-v1.md).

### Release

1. Set the new version in `manifest.json`, and add it to `versions.json` with the oldest Obsidian version it needs.
2. Run `npm version <version> --no-git-tag-version` for the two package files, then `npm run check-release`.
3. Commit and merge. Tag that commit on `main` with exactly the version, without a `v`, and push the tag.
4. GitHub builds a draft release with the three files. Add notes and publish it.
