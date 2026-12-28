# Milestone 1, review round 11: keys, types and comments

Issue: #1. PR: #6. Revises [v11](milestone-1-open-edit-save-v11.md). All four findings of Pi round 11 are real. They are gaps in the lookup by key and field.

| Finding | After |
| --- | --- |
| P2: `a` and `A` count as the same key | Keys are compared exactly |
| P2: an entry with a new type is not found | It is found by its key |
| P2: a field behind `%` counts as a field | Text behind `%` is skipped, except in values. The same goes for entries behind `%` and in `@comment{...}` |
| P3: the cursor leaves a number that gets braces | It stays in the number |

Commits: `docs: plan for review round 11`, `fix: find entries by their exact key, and skip comments`. Then push, reply, round 12. No merge.
