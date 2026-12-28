# Milestone 1, review round 7: the cursor follows its field

Issue: #1. PR: #6. Revises [v7](milestone-1-open-edit-save-v7.md). All four findings of Pi round 7 are real.

Several rounds have found new cases where the cursor lands in the wrong place after a sync. Each fix made the comparison of the two texts smarter, and it still has to guess. This round changes the approach: **the cursor belongs to an entry key and a field name**, and both can be looked up in the new text. The comparison is only the fallback, for example if a key occurs twice.

| Finding | My rating | Decision |
| --- | --- | --- |
| P2: the cursor stays behind when entries change places | P2 | Fix: it follows key and field |
| P2: a new field `titleaddon` before `title` takes the cursor | P2 | Fix: an addition is placed between words if it can be |
| P3: "replace all" takes seconds with mixed line endings | P3 | Fix: one pass over the line breaks |
| P3: regexp "replace all" with "by word" stops early | P3 | **Defer to #9**, a CodeMirror bug |

Commits: `docs: plan for review round 7`, `fix: the cursor follows its entry and field`. Then push, reply, round 8. No merge.
