import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const IDENTITY = {
  GIT_AUTHOR_NAME: 'KiCI',
  GIT_AUTHOR_EMAIL: 'noreply@kici.dev',
  GIT_COMMITTER_NAME: 'KiCI',
  GIT_COMMITTER_EMAIL: 'noreply@kici.dev',
};

/**
 * @param {string[]} args
 * @param {{ cwd: string, env?: Record<string, string> }} options `env` adds to the environment of the process
 * @returns {Promise<string>} the output, without the last line break. A failure rejects with the error text of git
 */
export async function runGit(args, { cwd, env }) {
  const { stdout } = await promisify(execFile)('git', args, {
    cwd,
    env: { ...process.env, ...env },
  });
  return stdout.trimEnd();
}

/**
 * Replaces the branch gh-pages of the remote with one commit that holds the site.
 * Pushes nothing when `sha` is not the head of main on the remote, because a run of
 * an older commit can end last.
 *
 * @param {object} options
 * @param {string} options.site the absolute path of the assembled site
 * @param {string} options.remote
 * @param {string} options.sha the commit that the site comes from
 * @param {string} options.cwd a checkout, which stores the new git objects
 * @param {typeof runGit} options.run
 * @returns {Promise<boolean>} whether it pushed the site
 */
export async function publishPages({ site, remote, sha, cwd, run }) {
  const temporary = await mkdtemp(join(tmpdir(), 'publish-pages-'));
  try {
    // A separate index keeps the staged files of the checkout out of the commit.
    const options = { cwd, env: { ...IDENTITY, GIT_INDEX_FILE: join(temporary, 'index') } };
    await run([`--work-tree=${site}`, 'add', '-A', '-f'], options);
    const tree = await run(['write-tree'], options);
    const commit = await run(['commit-tree', tree, '-m', `Publish ${sha}`], options);
    const head = await run(['ls-remote', remote, 'refs/heads/main'], options);
    if (head.split('\t')[0] !== sha) return false;
    await run(['push', '--force', remote, `${commit}:refs/heads/gh-pages`], options);
    return true;
  } finally {
    await rm(temporary, { recursive: true });
  }
}

if (import.meta.main) {
  const [repo, sha] = process.argv.slice(2);
  if (!repo || !sha) {
    console.error('Usage: node scripts/publish-pages.mjs <owner/repo> <sha>');
    process.exit(1);
  }
  const root = join(import.meta.dirname, '..');
  const published = await publishPages({
    site: join(root, '_site'),
    remote: `git@github.com:${repo}.git`,
    sha,
    cwd: root,
    run: runGit,
  });
  console.log(
    published
      ? `Published the site of ${sha}`
      : `Published nothing: ${sha} is not the head of main`,
  );
}
