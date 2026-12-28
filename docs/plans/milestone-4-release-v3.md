# Milestone 4, review round 2: scrolling and settings

Issue: #4. PR: #10. Revises [v2](milestone-4-release-v2.md). All four findings are real.

| Finding | After |
| --- | --- |
| P2: without wrapping, the next file opens scrolled to the side | A file opens at its start |
| P3: changing a setting jumps back to a cursor that was out of sight | It scrolls only if the cursor itself was visible, not just its line |
| P3: the switches show old values after sync changed the settings | An open settings tab is drawn again |
| P3: lint does not check the plugin id for forbidden words | It does |

Commits: `docs: plan for milestone 4 review round 2`, `fix: keep the reading position, and the switches up to date`. Then push, reply, round 3. No merge.
