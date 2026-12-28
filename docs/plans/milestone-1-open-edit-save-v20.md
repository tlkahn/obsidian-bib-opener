# Milestone 1, review round 19: whole comment lines, whole letters

Issue: #1. PR: #6. Revises [v19](milestone-1-open-edit-save-v19.md). Both findings of Pi round 19 are real.

| Finding | After |
| --- | --- |
| P2: a selected comment line loses its selection when a field is added above it | The line break behind a comment and the spaces in front of it are found again together with the comment |
| P3: a sync can leave the cursor between a letter and its accent | It moves behind the accent. Accents also count as parts of words |

Commits: `docs: plan for review round 19`, `fix: keep comment lines and accents whole`. Then push, reply, round 20. No merge.
