import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { loadExperiments, PAGES_URL } from './experiments.mjs';

const START = '<!-- experiments:start -->';
const END = '<!-- experiments:end -->';

// The colon of a URL is escaped too: GitHub would link the URL with the
// backslashes of the other escapes in it.
function escapeMarkdown(text) {
  return text.replace(/[\\`*_[\]<&~]|:(?=\/\/)/g, '\\$&');
}

/** @param {import('./experiments.mjs').Experiment[]} experiments */
export function renderIndex(experiments) {
  if (experiments.length === 0) return 'No experiments yet.';
  return experiments
    .map(({ slug, title, description, emoji, site }) => {
      const links = [`[source](experiments/${slug}/)`];
      if (site) links.unshift(`[live page](${PAGES_URL}${slug}/)`);
      return `- ${emoji} **${escapeMarkdown(title)}**: ${escapeMarkdown(description)} (${links.join(', ')})`;
    })
    .join('\n');
}

/**
 * @param {string} readme
 * @param {string} index
 */
export function replaceIndex(readme, index) {
  const block = new RegExp(`${START}[\\s\\S]*?${END}`);
  if (!block.test(readme)) {
    throw new Error(`README.md must contain ${START}, then ${END}`);
  }
  return readme.replace(block, () => `${START}\n\n${index}\n\n${END}`);
}

/**
 * @param {string} root the repo root
 * @param {{ check: boolean }} options with `check`, a stale README stays as it is
 * @returns {Promise<boolean>} true when the index in README.md is current
 */
export async function updateReadme(root, { check }) {
  const path = join(root, 'README.md');
  const readme = await readFile(path, 'utf8');
  const updated = replaceIndex(readme, renderIndex(await loadExperiments(root)));
  if (updated === readme) return true;
  if (check) return false;
  await writeFile(path, updated);
  return true;
}

if (import.meta.main) {
  const current = await updateReadme(join(import.meta.dirname, '..'), {
    check: process.argv.includes('--check'),
  });
  if (!current) {
    console.error('README index is stale; run mise run repo:index');
    process.exitCode = 1;
  }
}
