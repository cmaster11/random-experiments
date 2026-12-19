# Falafel roller

A lumpy falafel that rolls around any web page when the visitor tilts the phone. The sides of the
viewport are its walls. The visitor can also drag and throw it.

[See the demo page](https://cmaster11.github.io/random-experiments/falafel-roller/).

## Add it to a page

<!-- prettier-ignore -->
```html
<script src="https://cmaster11.github.io/random-experiments/falafel-roller/falafel.js" async></script>
```

The page stays usable: only the falafel itself takes touches and clicks. The script needs no
stylesheet and no global variable. With a strict Content Security Policy, allow the script URL in
`script-src`.

## Who sees the falafel

Only a visitor with a device that supports tilt sees it:

- On iPhone and iPad, the falafel shows at once with the tooltip `tap me`. The tap asks for the
  motion permission. If the visitor denies it, the falafel goes away.
- On other devices, the falafel shows when the tilt sensor sends its first reading. A computer
  without a sensor never shows it.

Browsers give the tilt only to pages on `https`.

If the visitor prefers reduced motion, the falafel lies still at the bottom until the first touch. The
tooltip `tap me` shows there too.

Each tap on the falafel shows a greeting for two seconds.

## Develop

Run the tasks in this folder:

| Command          | What it does                                  |
| ---------------- | --------------------------------------------- |
| `mise run setup` | Installs the packages                         |
| `mise run lint`  | Runs ESLint and the type check                |
| `mise run test`  | Runs the unit tests                           |
| `mise run build` | Builds the script and the demo page (`dist/`) |
| `mise run e2e`   | Runs the browser tests                        |

The browser tests use the Chromium of Playwright. To use another one, set `CHROMIUM_PATH`.

`node build.mjs --serve 4173` serves the demo on `http://127.0.0.1:4173` and builds it again on each
request.

`src/outline.ts` makes the polygon that both the drawing and the physics use, so the falafel rolls
on the ridges that you see.
