# Bib Opener

An Obsidian plugin that opens and edits BibTeX (`.bib`) files in a normal Obsidian tab. The file stays plain BibTeX: the plugin changes only what you type and keeps the line endings.

Status: in development. See the [spec](docs/spec/bib-opener-v1.md).

## Good to know

- Only one plugin can open `.bib` files. If another one already does, Bib Opener shows a notice. Turn the other plugin off, then turn Bib Opener off and on again.
- Obsidian removes a UTF-8 byte order mark when it reads a file, so the mark is gone after the first edit.

## Development

```bash
npm install
npm test         # unit tests
npm run lint
npm run build    # type check, then main.js
npm run e2e      # drives a real Obsidian with a temporary vault, macOS by default
```

`npm run e2e` starts its own Obsidian windows with a separate profile. It does not touch your vaults or a running Obsidian. Set `OBSIDIAN_PATH` if Obsidian is not in `/Applications`.
