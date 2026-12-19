# Felafel roller

A lumpy felafel that rolls around any web page when the visitor tilts the phone. The sides of the
viewport are its walls. The visitor can also drag and throw it.

[See the demo page](https://cmaster11.github.io/random-experiments/felafel-roller/).

## Add it to a page

<!-- prettier-ignore -->
```html
<script src="https://cmaster11.github.io/random-experiments/felafel-roller/felafel.js" async></script>
```

The page stays usable: only the felafel itself takes touches and clicks. The script needs no
stylesheet and no global variable. With a strict Content Security Policy, allow the script URL in
`script-src`.

## Who sees the felafel

Only a visitor with a touchscreen and a device that supports tilt sees it. A MacBook never shows it.

- On iPhone and iPad, the felafel shows at once with the tooltip `tap me`. The tap asks for the
  motion permission. If the visitor denies it, the felafel goes away.
- On other devices, the felafel shows when the tilt sensor sends its first reading. A computer
  without a sensor never shows it.

Browsers give the tilt only to pages on `https`.

If the visitor prefers reduced motion, the felafel lies still at the bottom until the first touch. The
tooltip `tap me` shows there too.

Each tap on the felafel shows a greeting for two seconds.

## Develop

Run the tasks in this folder:

| Command          | What it does                                  |
| ---------------- | --------------------------------------------- |
| `mise run setup` | Installs the packages                         |
| `mise run lint`  | Runs ESLint and the type check                |
| `mise run test`  | Runs the unit tests                           |
| `mise run build` | Builds the script and the demo page (`dist/`) |
| `mise run e2e`   | Runs the browser tests                        |

CI does not run the browser tests, so run them before each commit. They use the Chromium of
Playwright. Install it with `pnpm playwright install chromium`, or set `CHROMIUM_PATH` to another
Chromium.

`node build.mjs --serve 4173` serves the demo on `http://127.0.0.1:4173` and builds it again on each
request.

`src/outline.ts` makes the polygon that both the drawing and the physics use, so the felafel rolls
on the ridges that you see.
