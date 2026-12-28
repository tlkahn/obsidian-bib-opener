# Milestone 2, review round 1: one set of parsing rules

Issue: #2. PR: #7. Revises [v1](milestone-2-highlighting-v1.md). All seven findings of Pi round 1 are confirmed.

| Finding | After |
| --- | --- |
| P1: an external change can hide a new entry inside a fold, and deleting the fold deletes both | Folds that an external change touches are opened |
| P2: an unclosed value swallows indented entries | Recovery also works for indented entries |
| P3: `% }` ends a fold early | Folding uses the tokenizer |
| P3: no fold if the brace is on the next line | Folding uses the tokenizer |
| P3: entries inside `@comment(...)` or with the brace on the next line look active | The tokenizer handles both, as Biber does |
| P3: types with a hyphen | Accepted |
| P3: a parenthesis in a value marks a correct brace as wrong | Only `{}` is matched |

## Design

- `bibtex-folding.ts` loses its own scanner and runs the tokenizer from the entry's first line. Three findings came from the two disagreeing.
- The suggested rule for indented entries (allow any leading space) is too wide. Wrapped abstracts contain lines such as `  @smith (2020) shows`. An indented line only counts as a new entry if a key or name with `,` or `=` follows the bracket, or the line ends there.

## Behaviour to accept

- Parentheses are not matched any more, also not as entry delimiters `@misc(...)`, which are rare.

## Tests

Pi's inputs as failing tests first, plus: a fold that is not touched stays closed, and an indented `@smith (2020)` in a value stays a string.

Commits: `docs: plan for review round 1`, `fix: open folds that an external change touches`, `fix: fold and recover with the tokenizer's rules`. Then push, reply, round 2. No merge.
