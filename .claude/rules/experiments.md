---
paths:
  - 'experiments/**'
---

# The contract of an experiment folder

## Folder

- The path is `experiments/<slug>/`, with the slug in kebab-case.
- The folder is self-contained and can use any language. It imports nothing from another experiment.
- `README.md` says what the experiment is and how to run it.
- The files follow the root `.prettierrc`: `mise run repo:lint` checks them with Prettier. Put build
  output in `dist/` or add it to the root `.gitignore`, because Prettier reads no nested one.

## `experiment.json`

| Field         | Value                                                                   |
| ------------- | ----------------------------------------------------------------------- |
| `title`       | One line of at most 40 characters, with single spaces between the words |
| `description` | One line, with single spaces between the words                          |
| `emoji`       | One emoji                                                               |
| `created`     | The date, as `YYYY-MM-DD`                                               |
| `site`        | The built static folder. Omit it when there is no page                  |

`scripts/experiments.mjs` rejects any other field. After a change of `experiment.json`,
run `mise run repo:index`.

## `.mise.toml`

Define the tasks `setup`, `lint`, `test` and `build`. Pin each extra tool of the experiment here.

## Site

The built folder must hold an `index.html`. Use relative URLs: GitHub Pages serves the site under
`/random-experiments/<slug>/`, not under `/`.
