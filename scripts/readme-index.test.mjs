import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { renderIndex, replaceIndex, updateReadme } from './readme-index.mjs';

const valid = {
  title: 'Felafel roller',
  description: 'A felafel that rolls.',
  emoji: '🧆',
  created: '2026-12-19',
  site: 'dist',
};

const staleReadme = 'a\n<!-- experiments:start -->\nold\n<!-- experiments:end -->\nb\n';

async function createRepo(t) {
  const root = await mkdtemp(join(tmpdir(), 'readme-index-'));
  t.after(() => rm(root, { recursive: true }));
  const folder = join(root, 'experiments', 'felafel-roller');
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, 'experiment.json'), JSON.stringify(valid));
  await writeFile(join(root, 'README.md'), staleReadme);
  return root;
}

test('links the live page and the source', () => {
  const index = renderIndex([{ slug: 'felafel-roller', ...valid }]);
  assert.match(index, /https:\/\/cmaster11\.github\.io\/random-experiments\/felafel-roller\//);
  assert.match(index, /\(experiments\/felafel-roller\/?\)/);
});

test('an experiment without a site has only the source link', () => {
  const { site, ...backend } = valid;
  const index = renderIndex([{ slug: 'x', ...backend }]);
  assert.doesNotMatch(index, /github\.io/);
  assert.match(index, /\(experiments\/x\/?\)/);
});

test('writes one line per experiment', () => {
  const index = renderIndex([
    { slug: 'a', ...valid },
    { slug: 'b', ...valid },
  ]);
  assert.equal(index.split('\n').length, 2);
});

test('escapes Markdown in the title and the description', () => {
  const index = renderIndex([
    {
      slug: 'a',
      ...valid,
      title: '*fast* __init__ `code` back\\slash',
      description: '[a](b) <b> &amp; ~~old~~ https://example.com/a_b',
    },
  ]);
  assert.ok(
    index.includes(
      String.raw`**\*fast\* \_\_init\_\_ \`code\` back\\slash**: ` +
        String.raw`\[a\](b) \<b> \&amp; \~\~old\~\~ https\://example.com/a\_b (`,
    ),
    index,
  );
});

test('says when there are no experiments', () => {
  assert.equal(renderIndex([]), 'No experiments yet.');
});

test('replaces only the text between the markers', () => {
  assert.equal(
    replaceIndex(staleReadme, 'new'),
    'a\n<!-- experiments:start -->\n\nnew\n\n<!-- experiments:end -->\nb\n',
  );
});

test('keeps a dollar sign in the index', () => {
  assert.match(replaceIndex(staleReadme, "costs $' and $&"), /\ncosts \$' and \$&\n/);
});

test('fails without markers', () => {
  assert.throws(() => replaceIndex('a', 'new'), /experiments:start/);
});

test('the check reports a stale README and does not write it', async (t) => {
  const root = await createRepo(t);
  assert.equal(await updateReadme(root, { check: true }), false);
  assert.equal(await readFile(join(root, 'README.md'), 'utf8'), staleReadme);
});

test('the check passes after the README is written', async (t) => {
  const root = await createRepo(t);
  assert.equal(await updateReadme(root, { check: false }), true);
  assert.match(await readFile(join(root, 'README.md'), 'utf8'), /Felafel roller/);
  assert.equal(await updateReadme(root, { check: true }), true);
});
