# Milestone 1, review round 4: positions in replaced text

Issue: #1. PR: #6. Revises [v4](milestone-1-open-edit-save-v4.md). All six findings of Pi round 4 are confirmed.

| Finding | After |
| --- | --- |
| P1: an external change can put the cursor inside a character such as 𠀀, and typing corrupts it | Changes never start or end inside a surrogate pair |
| P2: replacing one line break changes later ones | Marks of deleted breaks are dropped before the rest is moved |
| P2: a leftover cursor in another entry after sync | An external change keeps only the main selection |
| P2: inverted selection after a local "replace all" | The guard from round 3 now covers every change |
| P2: a selection over several lines makes a wrong query | Search starts empty then, because the field holds one line |
| P3: "move line" throws with several selections at the edge | The command does nothing then |

## Common cause

CodeMirror keeps a position at the start of replaced text, and moves one at the end to the other side. Rounds 3 and 4 found this in the selection and in the marks. Both are now handled where the mapping happens.

## Tests

Pi's inputs. The random test now compares with a model of the file after every single edit. It would have found the second finding.

Commits: `docs: plan for review round 4`, `fix: characters, line breaks and selections in replaced text`. Then push, reply, round 5. No merge.
