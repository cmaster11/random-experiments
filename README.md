# Random experiments

Small experiments of any kind, in any language. Each experiment has its own folder in
`experiments/`, with its own tools and its own README.

## Experiments

<!-- experiments:start -->

- 🧆 **Felafel roller**: A lumpy felafel that rolls around any web page when you tilt your phone. ([live page](https://cmaster11.github.io/random-experiments/felafel-roller/), [source](experiments/felafel-roller/))

<!-- experiments:end -->

## Add an experiment

1. Create the folder `experiments/<slug>/`. Use a kebab-case name.
2. Add an `experiment.json`:

   ```json
   {
     "title": "My experiment",
     "description": "One line that says what it does.",
     "emoji": "🧪",
     "created": "2026-01-31",
     "site": "dist"
   }
   ```

   `site` is the folder that holds the built static page. Omit it when the experiment has no page.

3. Add a `README.md` that says what the experiment is and how to run it.
4. Add a `.mise.toml` with the tasks `setup`, `lint`, `test` and `build`. Run
   `mise -C experiments/<slug> trust`, because mise does not run an untrusted config.
5. Run `mise run repo:index` to update the list above.
6. Run `mise run repo:lint`.

[`.claude/rules/experiments.md`](.claude/rules/experiments.md) holds the full contract.

## Commands

Install [mise](https://mise.jdx.dev/). Then run these commands in the repo root:

```sh
mise trust
mise install
mise exec -- pnpm install
mise exec -- pnpm --dir .kici install
```

| Command               | What it does                                                                     |
| --------------------- | -------------------------------------------------------------------------------- |
| `mise run repo:lint`  | Runs ESLint, Prettier, the workflow type check, the README index check, gitleaks |
| `mise run repo:test`  | Runs the tests of the root scripts                                               |
| `mise run repo:index` | Writes the experiment list in this README                                        |
| `mise run repo:site`  | Assembles the Pages site in `_site/`                                             |

Run the tasks of an experiment in its own folder, for example
`mise -C experiments/<slug> run test`.

## Deployment

[KiCI](https://kici.dev) checks each pull request from this repo and each push to `main`. The workflow
[`.kici/workflows/ci.ts`](.kici/workflows/ci.ts) runs the root checks and the tasks `setup`, `lint`,
`test` and `build` of each experiment.

After a push to `main`, the workflow also publishes the
[Pages site](https://cmaster11.github.io/random-experiments/). The site holds the landing page and
the built page of each experiment in `<slug>/`. GitHub Pages serves it from the branch `gh-pages`,
which holds one commit, `Publish <sha>`, without the earlier history.

To see the site locally, run the `build` task of each experiment that has a `site`. Then run
`mise run repo:site`, which writes the site to `_site/`.

## License

[MIT](LICENSE)
