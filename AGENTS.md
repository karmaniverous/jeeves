<!-- repo-tools: managed block start (do not edit) -->

## Shared gates

`npm run verify` is the one definition of green: run it before every push. It checks the synced files, formatting, lint, types and unused code, then tests and builds, and in a repository with workspaces runs each package's own `verify`. The scripts in `package.json` show exactly what it runs. Add this repository's own gates in `verify:repo`.

Every gate passes with zero errors and zero warnings. Never weaken a gate to pass it: fix the code. CI runs the commands that the repository's CI workflow lists.

Synced files are written by `npm run sync`. Edit only the lines outside a managed block; change shared content in `repo-tools` itself.

<!-- repo-tools: managed block end -->

## This repository

- `npm run verify:repo` packs what is in `dist` and proves every entry point in a consumer project, with and without the optional peers. `verify` has just built it; to run the check on its own, use `npm run check:packed`, which builds first.
- `entry-points.ts` says which optional peers each entry point may import. The build and that check both enforce it, so add a new entry point there.
