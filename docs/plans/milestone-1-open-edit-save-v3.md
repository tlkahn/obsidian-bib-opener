# Milestone 1, review round 2: an external change ends the undo history

Issue: #1. PR: #6. Revises [v2](milestone-1-open-edit-save-v2.md). All four findings of Pi round 2 are confirmed.

## Findings

| Finding | Verdict | After |
| --- | --- | --- |
| P1: undo after an external change can edit another entry | Confirmed. BibTeX repeats lines such as `}` and `year = {2024}`, so a diff cannot always tell which entry a position belongs to | Undo steps are never moved, because an external change clears them |
| P2: an update throws after a mixed tail was deleted | Confirmed. Caused by the round 1 fix | Same rule. Line break information is not mapped through external changes any more |
| P3: undo forgets a line break when the majority changes | Confirmed. Caused by the round 1 fix | Same rule |
| P3: a wrong `OBSIDIAN_PATH` crashes the end-to-end run | Confirmed | Reported as a failure, temporary files removed |

## Options for undo

| Option | Problem |
| --- | --- |
| Keep the steps and improve the diff | Still a guess. A wrong guess changes another entry and is saved without notice |
| Make the external change an undo step, as VS Code does | Cmd+Z meant for one's own typing would silently remove what sync just brought in |
| **Clear the undo history** | Undo does not reach back past an external change. No data can be damaged |

The third one fits the principle "lossless first".

## Behaviour to accept

- After sync, another program, or a second pane changes the open file, undo starts fresh.

## Design

- `BibEditor.update` applies the changes, then always clears the history. It does nothing if the content is the same.
- The diff stays, because the cursor needs it: a jump into another entry would misplace what the user types next. An added or removed block that could sit at several places is moved to the place where it starts with `@`.
- Line breaks: every step in the history now follows directly on the one before. Undo can restore the complete previous value, which is simpler than single marks.

## Tests in TDD order

1. Pi's four inputs. Undo changes nothing after an update
2. The cursor stays in its entry when a similar entry is added before or after it, or removed
3. Existing tests with random edits and full undo stay green

Commits: `docs: plan for review round 2`, `fix: end the undo history at an external change`, `test: report a wrong Obsidian path`. Then push, reply, round 3. No merge.
