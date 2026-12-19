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
4. Add a `.mise.toml` with the tasks `setup`, `lint`, `test` and `build`.
5. Run `mise run repo:index` to update the list above.

[`.claude/rules/experiments.md`](.claude/rules/experiments.md) holds the full contract.

## Commands

Install [mise](https://mise.jdx.dev/). Then run `mise install` and `mise exec -- pnpm install`
in the repo root.

| Command               | What it does                                            |
| --------------------- | ------------------------------------------------------- |
| `mise run repo:lint`  | Runs ESLint, Prettier, the README index check, gitleaks |
| `mise run repo:test`  | Runs the tests of the root scripts                      |
| `mise run repo:index` | Writes the experiment list in this README               |
| `mise run repo:site`  | Assembles the Pages site in `_site/`                    |

Run the tasks of an experiment in its own folder, for example
`mise -C experiments/<slug> run test`.

## Pages site

`mise run repo:site` writes the landing page and copies the built page of each experiment to
`_site/<slug>/`. First, run the `build` task of each experiment that has a `site`.

`node scripts/publish-pages.mjs <owner/repo> <sha>` pushes `_site/` to the branch `gh-pages` of the
GitHub repo over SSH. The branch then holds one commit, `Publish <sha>`, without the earlier
history.

## License

[MIT](LICENSE)
