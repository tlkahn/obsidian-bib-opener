# Milestone 1, review round 15: all characters of keys and names

Issue: #1. PR: #6. Revises [v15](milestone-1-open-edit-save-v15.md). All three findings of Pi round 15 are real.

| Finding | After |
| --- | --- |
| P2: a selected line above a comment loses its selection when a field is added between them | The end of a selection belongs to the text in front of it, also before a comment |
| P3: keys with `=` are cut there | The whole key counts, except in `@string{name = ...}` |
| P3: `author+an` and `editor+an` count as the same field | All characters that BibTeX allows in field names count |

Commits: `docs: plan for review round 15`, `fix: read keys and field names completely`. Then push, reply, round 16. No merge.
