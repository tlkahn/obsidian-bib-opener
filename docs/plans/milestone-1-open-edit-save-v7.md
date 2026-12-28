# Milestone 1, review round 6: compare field by field

Issue: #1. PR: #6. Revises [v6](milestone-1-open-edit-save-v6.md). All four findings of Pi round 6 are real. Two of them come from my own fixes for round 5.

| Finding | My rating | Decision |
| --- | --- | --- |
| P2: the cursor jumps to another entry with a similar title | P2 | Fix: changed lines are paired by entry key and field name first, then compared word by word after their common start |
| P2: a line added right before a selection cancels the selection | P2 | Fix: only a change inside the selection does that |
| P2: "replace" can hit `title` in `booktitle` with "by word" or `^` | P3 | **Defer to #9.** The bug is in CodeMirror. It needs a cursor right before the match inside a longer word, and the wrong match is selected on screen before it is replaced |
| P3: after a very large change the cursor goes to the start | P3 | Fix: the common start and end of the file stay as they are |

Commits: `docs: plan for review round 6`, `fix: compare changed lines field by field`. Then push, reply, round 7. No merge.
