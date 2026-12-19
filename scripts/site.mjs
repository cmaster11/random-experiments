import { access, cp, mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { loadExperiments, REPO_URL, SOURCE_URL } from './experiments.mjs';

// The page is an album, and each experiment is a stamp in it. The dashed frames of the empty places
// are the background of the list, so the size of a cell must match the size of a background tile.
// The colors and the angles count from the last stamp, so the other stamps keep their look when an
// experiment with a newer date goes first.
const STYLE = `
:root {
  color-scheme: light dark;
  --album: light-dark(#dfe6e4, #15201f);
  --ink: light-dark(#17302e, #dbe6e2);
  --soft: light-dark(#46605c, #9db3ad);
  --paper: light-dark(#fffefa, #f0ede3);
  --shadow: light-dark(#17302e4d, #000000b3);
}
* {
  box-sizing: border-box;
  margin: 0;
}
body {
  min-height: 100svh;
  padding: clamp(32px, 6vh, 72px) 16px 24px;
  background: var(--album);
  color: var(--ink);
  font: 1.125rem/1.5 system-ui, sans-serif;
}
header,
main {
  max-width: 1280px;
  margin-inline: auto;
}
main {
  container-type: inline-size;
}
header {
  padding-inline: 14px;
}
h1,
h2 {
  font-family: Rockwell, 'Rockwell Nova', 'Roboto Slab', 'DejaVu Serif', 'Sitka Small', serif;
  font-weight: 700;
  hyphens: auto;
  overflow-wrap: anywhere;
  text-wrap: balance;
}
h1 {
  font-size: min(clamp(2.5rem, 7vw, 5rem), 17vw);
  line-height: 1;
  letter-spacing: -0.035em;
}
p {
  margin-top: 1.25rem;
  color: var(--soft);
}
p a {
  color: var(--ink);
  text-underline-offset: 0.2em;
}
ul {
  --columns: 1;
  --cell: round(down, 100cqi / var(--columns), 1px);
  --caption: 6rem;
  --row: round(var(--cell) + var(--caption), 1px);
  display: grid;
  grid-template-columns: repeat(var(--columns), var(--cell));
  grid-auto-rows: var(--row);
  width: calc(var(--columns) * var(--cell));
  min-height: calc(var(--row) * 2);
  margin-top: clamp(28px, 3.5vh, 48px);
  padding: 0;
  list-style: none;
  background: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'><rect x='20' y='20' style='width:calc(100% - 40px);height:calc(100% - 40px)' fill='none' stroke='%237f9690' stroke-opacity='.6' stroke-dasharray='1 5' stroke-linecap='round'/></svg>")
    0 0 / var(--cell) var(--row);
}
@container (width >= 20rem) {
  ul {
    --columns: 2;
  }
}
@container (width >= 33.75rem) {
  ul {
    --columns: 3;
  }
}
@container (width >= 53.75rem) {
  ul {
    --caption: 4.5rem;
    --columns: 4;
  }
}
@container (width >= 75rem) {
  ul {
    --columns: 5;
  }
}
li {
  display: grid;
  place-items: center;
  rotate: -1.2deg;
}
li:nth-last-child(3n + 2) {
  rotate: 1.6deg;
}
li:nth-last-child(4n + 3) {
  rotate: 0.5deg;
}
li a {
  /* The holes need a whole number of 12px steps on each side. */
  --hole: 12px;
  --tint: #8fc7b5;
  --postmark: 3.75rem;
  position: relative;
  display: flex;
  flex-direction: column;
  padding: 14px 14px 18px;
  width: round(down, var(--cell) - 20px, var(--hole));
  height: round(down, var(--row) - 20px, var(--hole));
  color: #17302e;
  text-decoration: none;
  filter: drop-shadow(0 1px 1px var(--shadow)) drop-shadow(0 4px 8px var(--shadow));
  transition: translate 0.2s ease-out;
}
li:nth-last-child(7n + 2) a {
  --tint: #f1bf4b;
}
li:nth-last-child(7n + 3) a {
  --tint: #e98a6d;
}
li:nth-last-child(7n + 4) a {
  --tint: #8db4dd;
}
li:nth-last-child(7n + 5) a {
  --tint: #c9a3cf;
}
li:nth-last-child(7n + 6) a {
  --tint: #bccd6b;
}
li:nth-last-child(7n) a {
  --tint: #a9b8c9;
}
li a::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  background: var(--paper);
  mask:
    linear-gradient(#000 0 0) center / calc(100% - var(--hole)) calc(100% - var(--hole)) no-repeat,
    radial-gradient(#0000 3.5px, #000 4px) calc(var(--hole) / -2) calc(var(--hole) / -2) /
      var(--hole) var(--hole);
}
li a:hover {
  translate: 0 -4px;
}
:focus-visible {
  outline: 3px solid var(--ink);
  outline-offset: 4px;
}
.picture {
  flex: 1;
  min-height: 0;
  container-type: size;
  display: grid;
  place-items: center;
  overflow: hidden;
  /* The postmark covers this part of the picture. */
  padding-top: calc(var(--postmark) - 8px);
  background: repeating-radial-gradient(circle at 50% 120%, #fff5 0 1px, #0000 1px 7px) var(--tint);
  line-height: 1;
}
.picture span {
  font-size: min(60cqi, 80cqb);
}
h2 {
  margin-top: 12px;
  line-height: 1.2;
  font-size: 0.9375rem;
}
small {
  margin-top: 4px;
  font-size: 0.8125rem;
}
time {
  position: absolute;
  top: 6px;
  right: 6px;
  display: grid;
  place-items: center;
  width: var(--postmark);
  padding-inline: 0.875rem;
  aspect-ratio: 1;
  border: 1.5px solid;
  border-radius: 50%;
  outline: 1px solid;
  outline-offset: -0.375rem;
  color: #23345c;
  font-size: 0.6875rem;
  font-weight: 600;
  line-height: 1.1;
  text-align: center;
  rotate: -14deg;
}
@media (prefers-reduced-motion: reduce) {
  li a {
    transition: none;
  }
}
`;

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

function escapeHtml(text) {
  return text.replace(/[&<>"]/g, (character) => ENTITIES[character]);
}

const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' });

function renderStamp({ slug, title, emoji, created, site }) {
  const date = dateFormat.format(new Date(created));
  return `<li>
<a href="${site ? `./${slug}/` : `${SOURCE_URL}${slug}`}">
<span class="picture" aria-hidden="true"><span>${escapeHtml(emoji)}</span></span>
<h2>${escapeHtml(title)}</h2>${site ? '' : '\n<small>Code on GitHub</small>'}
<time datetime="${created}">${date}</time>
</a>
</li>`;
}

/**
 * @param {import('./experiments.mjs').Experiment[]} experiments
 * @returns {string} the HTML of the landing page
 */
export function renderLanding(experiments) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Random experiments</title>
<meta name="description" content="Small experiments of any kind, in any language.">
<meta name="theme-color" content="#dfe6e4" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#15201f" media="(prefers-color-scheme: dark)">
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🧪</text></svg>">
<style>${STYLE}</style>
</head>
<body>
<header>
<h1>Random experi&shy;ments</h1>
<p>Small experiments of any kind, in any language. <a href="${REPO_URL}">See the code on GitHub</a></p>
</header>
<main>
<ul role="list">
${experiments.map(renderStamp).join('\n')}
</ul>
</main>
</body>
</html>
`;
}

async function copySite(root, slug, site, destination) {
  const folder = join(root, 'experiments', slug, site);
  try {
    await access(join(folder, 'index.html'));
  } catch (cause) {
    throw new Error(`Experiment "${slug}": ${site}/index.html is missing; build it first`, {
      cause,
    });
  }
  // A copied link would point to the local path of the original file.
  await cp(folder, destination, { recursive: true, dereference: true });
}

/**
 * Assembles the landing page and the built site of each experiment.
 *
 * @param {string} root the repo root
 * @param {string} out the output folder. A failed build leaves its earlier content in place
 */
export async function buildSite(root, out) {
  const experiments = await loadExperiments(root);
  const partial = `${out}.partial`;
  await rm(partial, { recursive: true, force: true });
  try {
    await mkdir(partial);
    for (const { slug, site } of experiments.filter(({ site }) => site)) {
      await copySite(root, slug, site, join(partial, slug));
    }
    await writeFile(join(partial, 'index.html'), renderLanding(experiments));
    // Without this file, GitHub Pages runs Jekyll, which drops the files that start with "_".
    await writeFile(join(partial, '.nojekyll'), '');
    await rm(out, { recursive: true, force: true });
    await rename(partial, out);
  } finally {
    await rm(partial, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const root = join(import.meta.dirname, '..');
  await buildSite(root, join(root, '_site'));
}
