# Milestone 1, review round 3: search and selection

Issue: #1. PR: #6. Revises [v3](milestone-1-open-edit-save-v3.md). All four findings of Pi round 3 are confirmed. None is about the undo rule from round 2.

| Finding | After |
| --- | --- |
| P2: an external change can leave an inverted selection, and the next Backspace throws | The selection is mapped explicitly. An inverted range becomes a cursor |
| P2: replacing with `\textit{...}` writes a tab | Plain search and replace take backslashes literally |
| P3: "all" in the search panel selects one match | Several selections are allowed |
| P3: a new blank line between a lone CR and an LF disappears on reload | The first break is written as CRLF |

## Behaviour to accept

- Plain search cannot find a line break with `\n` any more. With "regexp" on, `\n` and `\t` keep their usual meaning, also in the replacement.

## Design

The panel of `@codemirror/search` builds its queries without the `literal` option. A transaction filter sets it. That is smaller than an own panel.

## Tests

Pi's four inputs, a check that written text always reads back as the same lines after random edits, and an end-to-end case for search and replace, because Obsidian ships its own copy of CodeMirror.

Commits: `docs: plan for review round 3`, `fix: literal search, all matches, safe selection and line breaks`. Then push, reply, round 4. No merge.
