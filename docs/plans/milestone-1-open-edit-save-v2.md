# Milestone 1, review round 1: safe undo and line breaks

Issue: #1. PR: #6. Revises [v1](milestone-1-open-edit-save-v1.md). All five findings of Pi round 1 are confirmed.

## Findings

| Finding | Verdict | Now | After |
| --- | --- | --- | --- |
| P1: undo after an external change inserts text into another line | Confirmed | One replacement spans the untouched text between two external changes | Every changed place is its own change. Undo maps correctly |
| P2: an edit at the end of a line splits a CRLF in a mixed file | Confirmed | `\r` is editable text | Line breaks are atomic. The original kind is tracked beside the text |
| P2: the end-to-end run can reach a foreign Obsidian | Confirmed | Fixed port | Port chosen by the OS and read from the new profile |
| P3: a new kind of line ending resets cursor and undo | Confirmed, same cause as the CRLF finding | State is rebuilt | No rebuild is needed any more |
| P3: spaces in the checkout path | Confirmed | `%20` in the path | `fileURLToPath` |

## Design

- `text-change.ts`: `lineChanges(before, after)` runs a Myers diff over lines, then trims each changed block to its changed characters. It returns `null` when the texts differ in more than 1000 lines. Then the editor uses one replacement and clears the undo history, because positions cannot be trusted.
- `line-breaks.ts` replaces `line-endings.ts`. The document always uses `\n`. A state field holds the most common line break of the file, and marks for the breaks that differ. Marks move with edits. Undo restores the mark of a deleted break. The special `lineSeparator` for mixed files goes away.

## Behaviour to accept

- A new line in a mixed file gets the most common line break of that file.
- If the user and another program change the same words, undo can still land inside that changed place. It cannot reach other lines.

## Tests in TDD order

1. Undo after separate external changes (Pi's input)
2. `lineChanges`: several blocks, rebuilt text equals the target for random inputs, `null` above the limit
3. Too different: undo history is cleared, cursor stays in range
4. Mixed file: typing at the end of a CRLF line, joining lines with Backspace, undo of the join restores the CRLF, new line gets the common break
5. Update to another line ending keeps cursor and undo
6. Random edits with undo of everything return the original bytes

## Commits

1. `docs: plan for review round 1`
2. `fix: undo after an external change stays in its place`
3. `fix: keep line breaks whole in files with mixed line endings`
4. `test: use a private debug port in the end-to-end check`

Then push, reply in the threads, start round 2. No merge.
