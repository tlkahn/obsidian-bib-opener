# Milestone 4, review round 1: settings that stay true

Issue: #4. PR: #10. Revises [v1](milestone-4-release-v1.md).

| Finding | Decision |
| --- | --- |
| P2: without wrapping, text scrolls under the line numbers and both become unreadable | Fix: the gutter gets the background of the editor |
| P3: a setting that cannot be saved looks saved | Fix: a notice says that it only lasts until the restart |
| P3: a slow reload from sync can undo a newer choice | Fix: a reload that was overtaken is ignored |
| P3: the release check accepts an empty `minAppVersion` | Fix: it has to be x.y.z too |
| P3: lint only warns about a missing manifest field, so a release could still be built | Fix: this rule is an error now. v1 of this plan was wrong to say that CI already checks it |
| P3: the cursor can end up outside the window when wrapping is turned off | Fix: a cursor that was visible is scrolled into view |

Commits: `docs: plan for milestone 4 review round 1`, `fix: readable line numbers without wrapping, honest settings`. Then push, reply, round 2. No merge.
