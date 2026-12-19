import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { publishPages, runGit } from './publish-pages.mjs';

async function createCheckout(t) {
  const folder = await mkdtemp(join(tmpdir(), 'publish-pages-'));
  t.after(() => rm(folder, { recursive: true }));
  const remote = join(folder, 'remote.git');
  const cwd = join(folder, 'checkout');
  await runGit(['init', '--quiet', '--bare', remote], { cwd: folder });
  await runGit(['init', '--quiet', cwd], { cwd: folder });
  await writeFile(join(cwd, 'staged.txt'), 'staged');
  await runGit(['add', 'staged.txt'], { cwd });
  await writeFile(join(cwd, 'staged.txt'), 'changed after the add');
  await writeFile(join(cwd, 'untracked.txt'), 'untracked');
  return { remote, cwd, site: join(cwd, '_site') };
}

async function writeSite(site, files) {
  await rm(site, { recursive: true, force: true });
  await mkdir(site);
  for (const [name, content] of Object.entries(files)) {
    await writeFile(join(site, name), content);
  }
}

test('publishPages pushes one parentless commit to gh-pages', async (t) => {
  const { remote, cwd, site } = await createCheckout(t);
  const inRemote = (...args) => runGit(args, { cwd: remote });

  await writeSite(site, { 'index.html': 'first', 'old.js': 'old' });
  const status = await runGit(['status', '--porcelain'], { cwd });
  await publishPages({ site, remote, sha: 'aaa111', cwd, run: runGit });

  await writeSite(site, {
    '.gitignore': 'ignored.js',
    '.nojekyll': '',
    'ignored.js': 'ignored',
    'index.html': 'second',
  });
  await publishPages({ site, remote, sha: 'bbb222', cwd, run: runGit });

  assert.equal(await inRemote('rev-list', '--count', 'gh-pages'), '1');
  assert.deepEqual((await inRemote('ls-tree', '-r', '--name-only', 'gh-pages')).split('\n'), [
    '.gitignore',
    '.nojekyll',
    'ignored.js',
    'index.html',
  ]);
  assert.equal(await inRemote('show', 'gh-pages:index.html'), 'second');
  assert.equal(
    await inRemote('log', '--format=%s, %an <%ae>, %cn <%ce>', 'gh-pages'),
    'Publish bbb222, KiCI <noreply@kici.dev>, KiCI <noreply@kici.dev>',
  );
  assert.equal(await runGit(['status', '--porcelain'], { cwd }), status);
});

test('publishPages fails with the error text of git', async (t) => {
  const { remote, cwd, site } = await createCheckout(t);
  await writeSite(site, { 'index.html': 'page' });
  const run = (args, { env, ...options }) =>
    runGit(args, { ...options, env: { ...env, LC_ALL: 'C' } });
  await assert.rejects(
    publishPages({ site, remote: `${remote}.missing`, sha: 'aaa111', cwd, run }),
    /does not appear to be a git repository/,
  );
});

test('runGit keeps the environment of the process', async (t) => {
  process.env.GIT_AUTHOR_NAME = 'Inherited';
  t.after(() => delete process.env.GIT_AUTHOR_NAME);
  const identity = await runGit(['var', 'GIT_AUTHOR_IDENT'], {
    cwd: tmpdir(),
    env: { GIT_AUTHOR_EMAIL: 'added@example.com' },
  });
  assert.match(identity, /^Inherited <added@example\.com>/);
});
