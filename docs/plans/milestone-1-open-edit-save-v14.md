# Milestone 1, review round 13: the whole old value first

Issue: #1. PR: #6. Revises [v13](milestone-1-open-edit-save-v13.md). All five findings of Pi round 13 are real.

| Finding | After |
| --- | --- |
| P2: with an author added in front, the selection goes to the new author | If the old value is in the new one exactly once, as whole words, the position moves with it |
| P2: the same with Chinese titles, which have no spaces | As above. Chinese and Japanese text is also compared by character |
| P2: `@book % text` with the bracket on the next line is no entry | It is one |
| P2: the cursor leaves a comment inside an entry | The comment is found again by its text, in the same entry |
| P3: replace all with a regular expression skips an empty match at the start of the file | Not changed. The cause is in CodeMirror, tracked in #9 |

Also: a selection stays only if its text occurs as often in the value as before. Otherwise it is not clear which one it was, and it becomes a cursor.

Commits: `docs: plan for review round 13`, `fix: follow the whole old value first`. Then push, reply, round 14. No merge.
