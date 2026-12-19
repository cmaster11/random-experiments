import assert from 'node:assert/strict';
import { lstat, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { buildSite, renderLanding } from './site.mjs';

const valid = {
  title: 'Felafel roller',
  description: 'A felafel that rolls.',
  emoji: '🧆',
  created: '2026-12-19',
  site: 'dist',
};

async function createRepo(t, experiments) {
  const root = await mkdtemp(join(tmpdir(), 'site-'));
  t.after(() => rm(root, { recursive: true }));
  for (const [slug, { metadata, files }] of Object.entries(experiments)) {
    const folder = join(root, 'experiments', slug);
    await mkdir(join(folder, 'dist', 'assets'), { recursive: true });
    await writeFile(join(folder, 'experiment.json'), JSON.stringify(metadata));
    for (const [path, content] of Object.entries(files)) {
      await writeFile(join(folder, path), content);
    }
  }
  return { root, out: join(root, '_site') };
}

test('renderLanding escapes metadata', () => {
  const html = renderLanding([{ slug: 'a', ...valid, title: '<b>x</b>', emoji: '<i>&"' }]);
  assert.ok(html.includes('&lt;b&gt;x&lt;/b&gt;'));
  assert.ok(!html.includes('<b>x</b>'));
  assert.ok(html.includes('&lt;i&gt;&amp;&quot;'));
});

test('renderLanding links a site experiment to ./<slug>/ and a backend experiment to its source', () => {
  const { site, ...backend } = valid;
  const html = renderLanding([
    { slug: 'with-page', ...valid },
    { slug: 'code-only', ...backend },
  ]);
  assert.ok(html.includes('href="./with-page/"'));
  assert.ok(
    html.includes(
      'href="https://github.com/cmaster11/random-experiments/tree/main/experiments/code-only"',
    ),
  );
  assert.ok(!html.includes('./code-only/'));
});

test('renderLanding shows the date that the metadata holds', () => {
  const html = renderLanding([{ slug: 'a', ...valid, created: '2026-01-01' }]);
  assert.ok(html.includes('<time datetime="2026-01-01">1 Jan 2026</time>'));
});

test('buildSite copies each site folder and adds index.html and .nojekyll', async (t) => {
  const { site, ...backend } = valid;
  const { root, out } = await createRepo(t, {
    'with-page': {
      metadata: valid,
      files: { 'dist/index.html': 'page', 'dist/assets/app.js': 'script' },
    },
    'code-only': { metadata: backend, files: { 'main.py': 'code' } },
  });
  await symlink('app.js', join(root, 'experiments', 'with-page', 'dist', 'assets', 'link.js'));
  await buildSite(root, out);
  assert.deepEqual((await readdir(out)).sort(), ['.nojekyll', 'index.html', 'with-page']);
  assert.equal(await readFile(join(out, 'with-page', 'index.html'), 'utf8'), 'page');
  assert.equal(await readFile(join(out, 'with-page', 'assets', 'app.js'), 'utf8'), 'script');
  const link = join(out, 'with-page', 'assets', 'link.js');
  assert.ok((await lstat(link)).isFile());
  assert.equal(await readFile(link, 'utf8'), 'script');
  assert.match(await readFile(join(out, 'index.html'), 'utf8'), /\.\/with-page\//);
});

test('buildSite fails when a declared site folder has no index.html', async (t) => {
  const { root, out } = await createRepo(t, {
    built: { metadata: valid, files: { 'dist/index.html': 'page' } },
    'not-built': { metadata: valid, files: {} },
  });
  await mkdir(out);
  await writeFile(join(out, 'earlier.html'), 'earlier');
  await assert.rejects(buildSite(root, out), /"not-built".*dist\/index\.html/);
  assert.deepEqual(await readdir(out), ['earlier.html']);
  assert.deepEqual((await readdir(root)).sort(), ['_site', 'experiments']);
});

test('buildSite keeps the earlier output when a copy fails', async (t) => {
  const { root, out } = await createRepo(t, {
    a: { metadata: valid, files: { 'dist/index.html': 'page' } },
  });
  await mkdir(out);
  await writeFile(join(out, 'earlier.html'), 'earlier');
  await symlink('missing.js', join(root, 'experiments', 'a', 'dist', 'broken.js'));
  await assert.rejects(buildSite(root, out), /broken\.js/);
  assert.deepEqual(await readdir(out), ['earlier.html']);
  assert.deepEqual((await readdir(root)).sort(), ['_site', 'experiments']);
});

test('buildSite leaves no file of an earlier build in the output', async (t) => {
  const { root, out } = await createRepo(t, {
    a: { metadata: valid, files: { 'dist/index.html': 'page', 'dist/old.js': 'old' } },
  });
  await buildSite(root, out);
  await rm(join(root, 'experiments', 'a', 'dist', 'old.js'));
  await writeFile(join(out, 'stale.html'), 'stale');
  await buildSite(root, out);
  assert.deepEqual((await readdir(out)).sort(), ['.nojekyll', 'a', 'index.html']);
  assert.deepEqual(await readdir(join(out, 'a')), ['assets', 'index.html']);
});
