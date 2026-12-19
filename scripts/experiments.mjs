import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

export const PAGES_URL = 'https://cmaster11.github.io/random-experiments/';
export const REPO_URL = 'https://github.com/cmaster11/random-experiments';
export const SOURCE_URL = `${REPO_URL}/tree/main/experiments/`;

/**
 * @typedef {object} Experiment
 * @property {string} slug
 * @property {string} title
 * @property {string} description
 * @property {string} emoji
 * @property {string} created ISO date
 * @property {string} [site] the built static folder, relative to the experiment
 */

const KEBAB_CASE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const singleLine = {
  expected: 'one line of words, with one space between them',
  accepts: (value) => /^\S+( \S+)*$/.test(value),
};

const TITLE_LIMIT = 40;

const FIELDS = {
  title: {
    expected: `${singleLine.expected}, and at most ${TITLE_LIMIT} characters`,
    accepts: (value) => singleLine.accepts(value) && value.length <= TITLE_LIMIT,
  },
  description: singleLine,
  emoji: singleLine,
  created: {
    expected: 'a date such as 2026-01-31',
    accepts: (value) =>
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      // A date such as 2026-02-30 is invalid or moves to the next month.
      new Date(`${value}T00:00:00Z`).toJSON()?.startsWith(value),
  },
  site: {
    optional: true,
    expected: 'a folder inside the experiment, such as dist',
    accepts: (value) => /^\w[\w.-]*(\/\w[\w.-]*)*$/.test(value),
  },
};

/**
 * @param {string} slug
 * @param {string} json the content of experiment.json
 * @returns {Experiment}
 */
export function parseExperiment(slug, json) {
  if (!KEBAB_CASE.test(slug)) {
    throw new Error(`Experiment "${slug}": the folder name must be kebab-case`);
  }
  let metadata;
  try {
    metadata = JSON.parse(json);
  } catch (cause) {
    throw new Error(`Experiment "${slug}": experiment.json is not valid JSON`, { cause });
  }
  if (typeof metadata !== 'object' || metadata === null || Array.isArray(metadata)) {
    throw new Error(`Experiment "${slug}": experiment.json must hold a JSON object`);
  }
  for (const field of Object.keys(metadata)) {
    if (!Object.hasOwn(FIELDS, field)) {
      throw new Error(`Experiment "${slug}": unknown field "${field}"`);
    }
  }
  for (const [field, { optional, expected, accepts }] of Object.entries(FIELDS)) {
    if (optional && !Object.hasOwn(metadata, field)) continue;
    const value = metadata[field];
    if (typeof value !== 'string' || !accepts(value)) {
      throw new Error(`Experiment "${slug}": "${field}" must be ${expected}`);
    }
  }
  return { slug, ...metadata };
}

/**
 * @param {string} root the repo root
 * @returns {Promise<Experiment[]>} newest first, then by slug
 */
export async function loadExperiments(root) {
  const experiments = await Promise.all(
    (await listSlugs(root)).map(async (slug) =>
      parseExperiment(
        slug,
        await readFile(join(root, 'experiments', slug, 'experiment.json'), 'utf8'),
      ),
    ),
  );
  return experiments.sort(
    (a, b) => compareText(b.created, a.created) || compareText(a.slug, b.slug),
  );
}

// `localeCompare` would make the order depend on the locale of the host.
function compareText(a, b) {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

async function listSlugs(root) {
  try {
    const entries = await readdir(join(root, 'experiments'), { withFileTypes: true });
    return entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}
