# Milestone 1, review round 12: text that is no field

Issue: #1. PR: #6. Revises [v12](milestone-1-open-edit-save-v12.md). All three findings of Pi round 12 are real.

| Finding | After |
| --- | --- |
| P2: `@smith (2020)` at the start of a line in a note counts as an entry | In a value, only a header with a key and `,` or `=` starts a new entry |
| P2: the cursor leaves a comment between two entries when an entry is added above it | A line between entries is found again by its text |
| P3: the cursor leaves `jan` when it becomes `jan # {--} # feb` | Joined values are compared as a whole |

To accept: a note with a complete entry header at the start of a line, such as `@misc{key,`, still counts as an entry. That rule keeps an entry without a closing bracket from hiding all entries below it.

Commits: `docs: plan for review round 12`, `fix: keep the cursor in comments and joined values`. Then push, reply, round 13. No merge.
