# Milestone 1, review round 5: selection and cursor during a sync

Issue: #1. PR: #6. Revises [v5](milestone-1-open-edit-save-v5.md). All seven findings of Pi round 5 are real.

| Finding | My rating | Decision |
| --- | --- | --- |
| P1: a selection grows over an entry that a sync adds | P2 | Fix: if the selected text is touched, the selection becomes a cursor |
| P1: dropping dragged text after a sync deletes new text | P3, needs a sync during a drag | Fix, it is cheap: such a drop is ignored |
| P1: "go to line" can stop inside a character | P2 | Fix in the general guard: no command can leave a cursor there |
| P2: two changes on one line move the cursor to another field | P2 | Fix: changed blocks are compared word by word |
| P2: a regexp replacement writes `undefined` for an empty group | P3 | **Defer.** It is a bug of CodeMirror, also in its newest version and in the copy that Obsidian ships |
| P3: a dropped file can land in the next file | P3 | Fix: dropping files into the editor is off |
| P3: moving a line up and down changes its CRLF to LF | P3 | **Defer.** Only files with mixed line endings, and only the line ending |

## Behaviour to accept

- Files cannot be dropped into the text any more. Text can.

A new issue collects the deferred findings.

Commits: `docs: plan for review round 5`, `fix: keep cursor and selection in place during a sync`. Then push, reply, round 6. No merge.
