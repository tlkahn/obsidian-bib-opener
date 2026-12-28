# Milestone 1, review round 8: fields, not lines

Issue: #1. PR: #6. Revises [v8](milestone-1-open-edit-save-v8.md). All four findings of Pi round 8 are real.

| Finding | My rating | Decision |
| --- | --- | --- |
| P2: the undo history takes 200 MB after 300 characters in a file with mixed line endings | P2 | Fix: small edits share the marks of the line breaks with the version before. Only mass edits build them anew |
| P2: a selection that starts in a comment is cancelled by a change elsewhere | P2 | Fix: a selection stays if its text is still the same |
| P2: the cursor leaves the title if an entry is only laid out anew | P2 | Fix: the cursor follows the name of the field in the text of the entry. Lines do not matter any more |
| P3: replacing `ice` also hits the end of the ligature in `Oﬃce` | P3 | **Defer to #9**, a CodeMirror bug |

Commits: `docs: plan for review round 8`, `fix: follow fields in any layout, small undo history`. Then push, reply, round 9. No merge.
