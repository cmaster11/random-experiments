DO NOT BE LAZY

# Random experiments

A public repo of independent experiments. Each experiment has one folder in `experiments/`. The
root holds only the shared checks and the scripts that read the experiment metadata.

## Rules

- **This repo is public: commit nothing private.** Read `.claude/rules/public-content.md` before
  each commit.
- `.claude/rules/experiments.md` holds the contract of an experiment folder. Read it before you add
  or change an experiment.
- `.claude/rules/ci.md` describes the KiCI workflow. After a change in `.kici/`, run
  `pnpm --dir .kici compile` and commit `.kici/kici.lock.json` in the same commit.
- Work on `main`, without feature branches. Use conventional commits in sentence case.
- Specs and plans stay uncommitted. Git ignores `docs/superpowers/` and `.superpowers/`.
- Write root scripts as `.mjs` modules in `scripts/`, with no runtime dependencies. Export the
  logic and test it with `node:test`.

## Commands

| Command               | When                                                                 |
| --------------------- | -------------------------------------------------------------------- |
| `mise run repo:lint`  | Before each commit and after it, because gitleaks scans only commits |
| `mise run repo:test`  | After a change in `scripts/`                                         |
| `mise run repo:index` | After a change of an `experiment.json`                               |
| `mise run repo:site`  | To check the landing page in a browser, after the experiment builds  |

The root tasks have the prefix `repo:`. The tasks of an experiment have no prefix and run in its
folder: `mise -C experiments/<slug> run <task>`.

## Completion criteria

A change is complete when all of these are true:

- The tests cover the change and pass.
- Lint has zero errors and zero warnings.
- The build passes.
- You tested each UI change in a real browser.
- The same commit updates the docs that the change affects.

DO NOT BE LAZY
