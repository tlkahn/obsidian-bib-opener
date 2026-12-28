# Milestone 2, review round 4: folds and cursors, checked at one place

Issue: #2. PR: #7. Revises [v4](milestone-2-highlighting-v4.md). All eight findings of Pi round 4 are real.

| Finding | After |
| --- | --- |
| P1: folding makes a selection larger, and Backspace deletes a field that was not selected | A selection that ends in hidden text becomes a cursor on the visible line |
| P1: inside a `@comment` block, a line can be folded together with real entries after the block | No folds start inside a comment block |
| P2: cut on a folded line takes only its first line | The first cut opens the fold, as with the commands that move lines |
| P2: with several cursors, one can stay in a closed fold | Every fold that holds a cursor or an end of a selection opens |
| P3: `%` right after the key | The key ends before `%` |
| P3: `@comment % text` with the bracket on the next line | It is a comment block |
| P3: `@comment` with an indented bracket on the next line has no fold | It has one |
| P3: opening folds is slow with hundreds of cursors | Looks only at the folds near each cursor |

## Design

- Only a `@comment` block changes what a line that looks like an entry means. So the fold code finds these blocks, and nothing else, once per version of the text. It starts at the last line before a block that is known to be outside of everything. Files without `@comment` cost one text search.
- One rule for the start of an entry or block, `startsEntry`, next to the tokenizer. PR #8 uses it too.

Commits: `docs: plan for milestone 2 review round 4`, `fix: folds never hide a cursor or other entries`. Then push, reply, round 5. No merge.
