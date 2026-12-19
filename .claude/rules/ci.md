---
paths:
  - '.kici/**'
  - 'scripts/**'
---

# CI with KiCI

`.kici/workflows/ci.ts` runs on each pull request to `main` and on each push to `main`:

| Job           | What it does                                                                         |
| ------------- | ------------------------------------------------------------------------------------ |
| `repo`        | Runs `repo:lint` and `repo:test`                                                     |
| `experiments` | Runs `setup`, `lint`, `test` and `build` of each experiment, then assembles `_site/` |
| `publish`     | Pushes `_site/` to the branch `gh-pages`, only after a push to `main`                |

A new experiment needs no workflow change: `experiments` lists the folders in `experiments/`.

## Lock file

KiCI runs `.kici/kici.lock.json`, and it rejects a lock file that does not match the source. After a
change in `.kici/`, run `pnpm --dir .kici compile`. Commit the lock file in the same commit.

The versions of `kici` and `@kici-dev/sdk` in `.kici/package.json` must match the KiCI release that
runs the workflow. After a version change, install and compile again.

## Deploy key

The KiCI context `random-experiments-pages` holds the secret `PAGES_DEPLOY_KEY`, a GitHub deploy key
with write access to this repo. The context admits only trusted runs on `main`. KiCI gives the key
to git only inside `repo.withWrite`. No script reads the key.

## Local run

`npx kici@0.30.0 preview push` shows the jobs of an event and runs nothing. Do not use
`kici run --local` to check that `publish` skips a pull request: KiCI 0.30.0 sends a push event there
for each event name.
