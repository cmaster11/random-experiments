---
paths:
  - 'experiments/**'
---

# The contract of an experiment folder

## Folder

- The path is `experiments/<slug>/`, with the slug in kebab-case.
- The folder is self-contained and can use any language. It imports nothing from another experiment.
- `README.md` says what the experiment is and how to run it.

## `experiment.json`

| Field         | Value                                                  |
| ------------- | ------------------------------------------------------ |
| `title`       | One line                                               |
| `description` | One line                                               |
| `emoji`       | One emoji                                              |
| `created`     | The date, as `YYYY-MM-DD`                              |
| `site`        | The built static folder. Omit it when there is no page |

`scripts/experiments.mjs` rejects any other field. After a change of this file, run
`mise run repo:index`.

## `.mise.toml`

Define the tasks `setup`, `lint`, `test` and `build`. Pin each extra tool of the experiment here.

## Site

Use relative URLs. GitHub Pages serves the site under `/random-experiments/<slug>/`, not under `/`.
