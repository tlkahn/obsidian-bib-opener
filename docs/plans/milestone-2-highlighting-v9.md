# Milestone 2, review round 8: folds without an end

Issue: #2. PR: #7. Revises [v8](milestone-2-highlighting-v8.md). All three findings of Pi round 8 are real.

| Finding | After |
| --- | --- |
| P1: a folded block that is not closed yet is not checked when text is added below it. Two folds from the same place then stay half open | A fold that does not end at its closing bracket is checked after every change. All folds that have to open do so |
| P3: a balanced entry is marked as unbalanced while a large file is still being read | No such mark until the whole text has been read |
| P3: `{` typed before a comma does not add `}` | It does |

Commits: `docs: plan for milestone 2 review round 8`, `fix: check folds of unfinished entries after every change`. Then push, reply, round 9. No merge.
