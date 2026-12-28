# Milestone 1, review round 18: ends of values and selections

Issue: #1. PR: #6. Revises [v18](milestone-1-open-edit-save-v18.md). All three findings of Pi round 18 are real.

| Finding | After |
| --- | --- |
| P2: a selection in a comment behind a joined value moves into the value | The end of a joined value is known too, so the comment is compared separately |
| P2: a selected `year=` ends up inside the braces that sync adds to the value | An end of a selection between two parts belongs to the selected part |
| P3: Alt+Down does nothing if one of several selections ends at the start of the last line | It moves the lines, because the last one is not selected |

Commits: `docs: plan for review round 18`, `fix: respect where values and selections end`. Then push, reply, round 19. No merge.
