# Milestone 4: release readiness

Issue: #4. Branch: `milestone-4-release`, from `milestone-3-navigation` (PR #8, not merged yet).

## What the issue gets wrong or misses

- The rules for the manifest text (name, id, description, licence) are already checked by `eslint-plugin-obsidianmd` in CI. The old validation workflow in `obsidian-releases` does not exist any more. What nobody checks is that the versions in `manifest.json`, `package.json`, `package-lock.json` and `versions.json` agree with each other and with the tag. Obsidian finds a release only by a tag that equals the version, without a `v`.
- The Obsidian guide recommends a signed build attestation. GitHub offers that for public repositories, and for private ones only on an Enterprise plan. This repository is private, so the step runs only once it is public.

## Design

| File | Role |
| --- | --- |
| `src/editor/bib-editor.ts` | `configure(options)`: line wrapping and line numbers through a compartment. Cursor, undo and folds stay |
| `src/settings.ts` | Defaults, reading of saved data, settings tab |
| `src/main.ts` | Loads and saves the settings, applies them to all open views, also when sync changes them |
| `scripts/check-release.mjs` | Compares the versions, with the tag as an optional argument |
| `.github/workflows/release.yml` | On a version tag: check, lint, test, build, then a **draft** release with the three files |
| `README.md` | Installation, use, settings, limits, conflicts, how to release |

## Tests in TDD order

1. Editor: both options off and on, cursor and undo survive, options survive a file switch, no save is requested
2. Settings: defaults, saved values, damaged values fall back to the defaults
3. Plugin: a changed setting is saved and reaches open views, also from sync. Views still open if the settings cannot be read
4. Release check: matching versions pass. Each file that disagrees, a wrong tag and a tag with `v` are named
5. End to end: the switches in the real settings window

## Decisions

- Both settings are on by default, as the editor behaves today.
- The release is a draft. Publishing stays a decision of the owner, and so does submitting to the community directory.
- No tag is pushed in this milestone, so the release workflow does not run on GitHub yet. Its steps are run locally.

## Commits

`docs: plan for milestone 4`, `feat: settings for line wrapping and line numbers`, `feat: release workflow with version check`, `docs: user guide`. Then push, PR against `milestone-3-navigation`, review loop. No merge.
