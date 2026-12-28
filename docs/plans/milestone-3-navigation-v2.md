# Milestone 3, review round 1: the right entry

Issue: #3. PR: #8. Revises [v1](milestone-3-navigation-v1.md). All five findings of Pi round 1 are confirmed.

| Finding | After |
| --- | --- |
| P2: "copy citation" gives the entry above for an indented entry after an open one | An open entry ends on the line before the next one |
| P2: "go to entry" lands on another entry if the file changed while the picker was open | The choice is looked up again by key. If it is gone, a notice says so |
| P2: entries after `%` are listed | Fixed in the tokenizer, PR #7 |
| P3: quotes disappear from titles and accents | Only the quotes around a value are removed |
| P3: `@smith (2020)` in a value becomes an entry | Fixed in the tokenizer, PR #7 |

With duplicate keys, the picker goes to the same one of them (first, second, ...) as before the change.

Commits: `docs: plan for milestone 3 review round 1`, `fix: always go to and cite the chosen entry`. Then push, reply, round 2. No merge.
