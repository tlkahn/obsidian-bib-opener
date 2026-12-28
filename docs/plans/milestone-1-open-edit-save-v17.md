# Milestone 1, review round 16: use what is certain

Issue: #1. PR: #6. Revises [v16](milestone-1-open-edit-save-v16.md). Both findings of Pi round 16 are real.

| Finding | After |
| --- | --- |
| P2: text pasted with the mouse into "Replace" shows, but Enter replaces with the old text | The search panel takes over every change of its fields at once |
| P2: a selected author is lost when another author is removed | A selection whose text occurs exactly once in the value before and after always stays. If the new value is a part of the old one, a cursor in that part stays too |

Commits: `docs: plan for review round 16`, `fix: keep selections that are certain, and use pasted search text`. Then push, reply, round 17. No merge.
