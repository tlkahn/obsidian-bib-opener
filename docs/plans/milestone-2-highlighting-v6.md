# Milestone 2, review round 5: one rule for hidden text

Issue: #2. PR: #7. Revises [v5](milestone-2-highlighting-v5.md). All five findings of Pi round 5 are real.

Each round found another command that reaches hidden text: moving lines, cut, and now Backspace and paste. This round replaces the search for commands by one rule for all of them: **if an edit by the user would change only a part of what a fold hides, the fold opens and the edit does not happen.** The next key press then acts on text that can be seen. "Replace", undo and changes of the file from outside are not affected.

| Finding | After |
| --- | --- |
| P1: a change above a fold turns its first line into a comment, and the old fold hides real entries | Such a fold opens |
| P2: Backspace right behind a fold deletes hidden text | The rule above |
| P2: pasting a copied line puts it into hidden text | The rule above |
| P3: copy without a selection takes a hidden line | The first copy opens the fold, as cut does |
| P3: entry types with accents, such as `@thèse`, are not recognized | Letters of all languages |

Commits: `docs: plan for milestone 2 review round 5`, `fix: no edit reaches hidden text unseen`. Then push, reply, round 6. No merge.
