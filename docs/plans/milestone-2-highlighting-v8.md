# Milestone 2, review round 7: one check for the start of a fold

Issue: #2. PR: #7. Revises [v7](milestone-2-highlighting-v7.md). All three findings of Pi round 7 are real.

| Finding | After |
| --- | --- |
| P1: a change above turns the `@comment` of a folded block into a part of a value, and the old fold hides real entries | After every change, each fold has to pass the same check as a new fold |
| P1: a real comment later on a line vouches for a `@comment(` at its start that is part of a value | Only a block that starts the line counts |
| P3: `@book` behind another entry, with its bracket on the next line, is not recognized | It is, as in pandoc and Biber |

Commits: `docs: plan for milestone 2 review round 7`, `fix: check old folds like new ones`. Then push, reply, round 8. No merge.
