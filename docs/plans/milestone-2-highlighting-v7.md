# Milestone 2, review round 6: comment blocks in context

Issue: #2. PR: #7. Revises [v6](milestone-2-highlighting-v6.md). All four findings of Pi round 6 are real.

| Finding | After |
| --- | --- |
| P1: `@comment(` at the start of a line in a value is taken for a real comment and hides the entries below | Only `@comment{` ends an open value. A fold on a `@comment` line needs a block that really starts there |
| P2: undo takes seconds after a mass edit if thousands of entries are folded | Folds are mapped once and checked in one pass |
| P3: text before `@comment` with the bracket on the next line | It is a comment block |
| P3: `@comment` with all of its text on the next line has no fold | It has one |

Commits: `docs: plan for milestone 2 review round 6`, `fix: read comment blocks in context`. Then push, reply, round 7. No merge.
