# Milestone 1, review round 14: repeated words, indentation, comments before "="

Issue: #1. PR: #6. Revises [v14](milestone-1-open-edit-save-v14.md). All three findings of Pi round 14 are real.

| Finding | After |
| --- | --- |
| P2: a cursor in the indentation of a field stays behind when the field moves | The indentation belongs to its field |
| P2: with two authors named John who change places, the selection goes to the wrong one | A word that occurs several times stays selected only if the whole value is the same. Otherwise it becomes a cursor |
| P3: `year % text` with `=` on the next line is no field | It is one |

To accept: if a value is rewritten, for example with its authors in another order, a cursor in it stays in the value, but its place there is a guess.

Commits: `docs: plan for review round 14`, `fix: keep repeated words selected only in the same value`. Then push, reply, round 15. No merge.
