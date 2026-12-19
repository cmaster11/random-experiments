import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { loadExperiments, parseExperiment } from './experiments.mjs';

const valid = {
  title: 'Felafel roller',
  description: 'A felafel that rolls.',
  emoji: '🧆',
  created: '2026-12-19',
  site: 'dist',
};

async function createRoot(t, experiments) {
  const root = await mkdtemp(join(tmpdir(), 'experiments-'));
  t.after(() => rm(root, { recursive: true }));
  for (const [slug, metadata] of Object.entries(experiments)) {
    const folder = join(root, 'experiments', slug);
    await mkdir(folder, { recursive: true });
    if (metadata) await writeFile(join(folder, 'experiment.json'), JSON.stringify(metadata));
  }
  return root;
}

test('parses a valid experiment', () => {
  assert.deepEqual(parseExperiment('felafel-roller', JSON.stringify(valid)), {
    slug: 'felafel-roller',
    ...valid,
  });
});

test('accepts an experiment without a site', () => {
  const { site, ...backend } = valid;
  assert.deepEqual(parseExperiment('x', JSON.stringify(backend)), { slug: 'x', ...backend });
});

test('names the slug and the field of a bad value', () => {
  for (const [field, value] of [
    ['title', ''],
    ['title', 'two\nlines'],
    ['title', 'two  spaces'],
    ['title', 'trailing space '],
    ['description', 3],
    ['emoji', undefined],
    ['created', '19/12/2026'],
    ['created', '2026-02-30'],
    ['site', '../x'],
    ['site', '/x'],
    ['site', ['dist']],
  ]) {
    const json = JSON.stringify({ ...valid, [field]: value });
    assert.throws(() => parseExperiment('a', json), new RegExp(`a.*${field}`));
  }
});

test('accepts a title of 40 characters and rejects a longer one', () => {
  const parse = (length) =>
    parseExperiment('a', JSON.stringify({ ...valid, title: 'x'.repeat(length) }));
  assert.equal(parse(40).title.length, 40);
  assert.throws(() => parse(41), /"a": "title" must be .*at most 40 characters/);
});

test('rejects an unknown field', () => {
  assert.throws(() => parseExperiment('a', JSON.stringify({ ...valid, sit: 'x' })), /a.*sit/);
});

test('names the slug of malformed JSON', () => {
  assert.throws(() => parseExperiment('felafel-roller', '{'), /felafel-roller.*JSON/);
});

test('names the slug when the JSON is not an object', () => {
  for (const json of ['null', '[]', '3', '"text"']) {
    assert.throws(
      () => parseExperiment('felafel-roller', json),
      /^Error: Experiment "felafel-roller": .*JSON object/,
    );
  }
});

test('rejects a slug that is not kebab-case', () => {
  assert.throws(() => parseExperiment('Bad Slug', JSON.stringify(valid)), /Bad Slug/);
});

test('loads the newest experiment first, then sorts by slug', async (t) => {
  const root = await createRoot(t, {
    older: { ...valid, created: '2026-01-31' },
    zulu: valid,
    tango: valid,
  });
  const experiments = await loadExperiments(root);
  assert.deepEqual(
    experiments.map(({ slug }) => slug),
    ['tango', 'zulu', 'older'],
  );
});

test('names the folder that has no experiment.json', async (t) => {
  const root = await createRoot(t, { 'no-metadata': undefined });
  await assert.rejects(loadExperiments(root), /no-metadata/);
});

test('a missing experiments folder gives no experiments', async (t) => {
  assert.deepEqual(await loadExperiments(await createRoot(t, {})), []);
});
