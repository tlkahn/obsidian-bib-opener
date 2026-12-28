# Milestone 2, review round 3: never edit hidden text

Issue: #2. PR: #7. Revises [v3](milestone-2-highlighting-v3.md). All five findings of Pi round 3 are confirmed.

| Finding | After |
| --- | --- |
| P1: a line such as `  @comment(text` inside a value can be folded and hides other entries | A fold is offered only on lines that start an entry whatever comes before them |
| P2: the cursor stays inside a fold and edits invisible text | Folding moves it to the visible end of the first line |
| P2: moving or copying a folded line tears the entry apart | The first key press opens the fold, the next one moves the line |
| P2: "replace all" takes seconds after "fold all" | Folds are mapped once per change |
| P3: `%` before the key | Fixed in the tokenizer. The same finding came up on PR #8 |

## Behaviour to accept

- An indented `@comment{` with text behind it on the same line cannot be folded.

Commits: `docs: plan for review round 3`, `fix: never edit text that a fold hides`. Then push, reply, round 4. No merge.
