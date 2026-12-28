# Milestone 1, review round 10: read the fields, do not guess them

Issue: #1. PR: #6. Revises [v10](milestone-1-open-edit-save-v10.md). All three findings of Pi round 10 are real. The first two have one cause: where the lookup by key and field fails or is wrong, a comparison of texts decides.

| Finding | After |
| --- | --- |
| P1: a renamed field moves the selection to another entry | If the entry is still there, the cursor stays in it. A selection survives only if its field was found and its text is the same. Otherwise it becomes a cursor |
| P2: `n=` in a value counts as a field | Fields are read with their braces and quotes. Only names at the level of the entry count |
| P2: text added before a selection cancels it | The start of a selection moves behind added text, its end stays before it |

Also: a key or field that occurs several times is found by its number, if there are as many as before.

To accept: if an entry gets a new key, or its field is renamed, a selection in it becomes a cursor.

Commits: `docs: plan for review round 10`, `fix: read fields instead of guessing them`. Then push, reply, round 11. No merge.
