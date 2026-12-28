# Milestone 2, review round 2: folds hide exactly one entry

Issue: #2. PR: #7. Revises [v2](milestone-2-highlighting-v2.md). All four findings of Pi round 2 are confirmed. Two findings on PR #8 have their cause here too.

| Finding | After |
| --- | --- |
| P1: changing the first line of a folded block can activate a hidden entry | After every change, local or external, a fold stays only if it hides exactly what folding that entry would hide now |
| P2: `% @article{...}` outside an entry looks active | `%` outside entries is a comment up to the end of the line |
| P2: recovery misses a type that stands alone on its line | Recognised at the start of a line |
| P3: a fold of an open entry swallows a following `@comment` | The fold ends there |
| PR #8, P3: `@smith (2020)` at the start of a line in a value | Parentheses need a key with `,` or `=`, as for indented lines |

## Checked at the source

pandoc and Biber 2.20 both treat `%` between entries as a comment, also in the middle of a line, which the finding does not mention. Classic BibTeX does not. This plugin follows pandoc and Biber.

`@comment(...)` is accepted by Biber, while pandoc reports an error. The highlighter follows Biber.

## Behaviour to accept

- A line in a value that contains only `@word` ends the entry above, for colours and navigation. The file itself is never touched.

Commits: `docs: plan for review round 2`, `fix: folds hide exactly one entry, percent comments outside entries`. Then push, reply, round 3. No merge.
