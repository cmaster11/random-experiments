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

A new push to `main` cancels the run of the earlier push. A new commit in a pull request cancels the
earlier run of that pull request. In KiCI 0.30.0, a job of the older run that starts late can cancel
the newer run instead. Then re-run the newer run.

`publish` pushes nothing when its commit is not the head of `main`. So a re-run of an old push does
not bring back an old site.

A new experiment needs no workflow change: `experiments` lists the folders in `experiments/`.

## Lock file

KiCI runs `.kici/kici.lock.json`, and it rejects a lock file that does not match the source. After a
change in `.kici/`, run `pnpm --dir .kici compile`. Commit the lock file in the same commit.

The versions of `kici` and `@kici-dev/sdk` in `.kici/package.json` must match the KiCI release that
runs the workflow. After a version change, install and compile again.

The agents cache the packages of `.kici/` under `lockfileHash` in `kici.lock.json`. That value is a
hash of the root `pnpm-lock.yaml`, not of `.kici/pnpm-lock.yaml`. After a change of the `.kici/`
packages, also update a root package in the same commit and check that `lockfileHash` changes.
Otherwise the agents can restore the old packages.

## Deploy key

The KiCI context `random-experiments-pages` holds the secret `PAGES_DEPLOY_KEY`, a GitHub deploy key
with write access to this repo. `publish` names the context in `gitCredentials` and does not bind it
with `context:`. So the key is not in `ctx.secrets`, and a pull request starts no check of the context.

KiCI checks the rules of the context when `repo.withWrite` asks for the key, and refuses an untrusted
run. A pull request from this repo is trusted and presents the branch `main`, so only the rule of
`publish` keeps it out.

Do not add a reviewer or a wait timer to the context: KiCI then refuses the key and does not hold the
job.

## Local run

`npx kici@0.30.0 preview push` shows the jobs of an event and runs nothing. Do not use
`kici run --local` to check that `publish` skips a pull request: KiCI 0.30.0 sends a push event there
for each event name.
