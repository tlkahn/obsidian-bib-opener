# Milestone 1, review round 17: name, value and rest

Issue: #1. PR: #6. Revises [v17](milestone-1-open-edit-save-v17.md). Both findings of Pi round 17 are real.

| Finding | After |
| --- | --- |
| P2: a selected field name `doi` moves into the URL in the value | The name, the value and the text behind the value are compared separately, so nothing moves from one into another |
| P2: a selected line whose entry moves to the end of the file leaves the cursor at another entry | The cursor stays with the entry that was selected |

Commits: `docs: plan for review round 17`, `fix: compare names and values separately`. Then push, reply, round 18. No merge.
