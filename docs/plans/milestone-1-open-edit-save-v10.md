# Milestone 1, review round 9: the field decides

Issue: #1. PR: #6. Revises [v9](milestone-1-open-edit-save-v9.md). All three findings of Pi round 9 are real.

| Finding | After |
| --- | --- |
| P1: a selected year that sync changes, and that a new entry also has, moves the selection to the new entry | If key and field are known, the comparison of the texts cannot overrule them. A selection with other text in it becomes a cursor in its field |
| P2: the cursor below the last entry moves into the entry when a field is added | A field ends before the closing bracket. Text after an entry belongs to no field |
| P2: pasting an image deletes the selected text | A paste without text does nothing |

Commits: `docs: plan for review round 9`, `fix: a selection never moves to another field`. Then push, reply, round 10. No merge.
