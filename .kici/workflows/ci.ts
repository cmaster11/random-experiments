import { isEventType, job, pr, push, rule, step, workflow, type StepContext } from '@kici-dev/sdk';

const runsOn = ['linux', 'container'];
const toolchain = { mise: { version: '2026.5.1' } };

const repo = job('repo', {
  runsOn,
  init: toolchain,
  // Gitleaks scans the whole history.
  checkout: { fetchDepth: 0 },
  steps: [
    step('install', async ({ $ }) => {
      await $`pnpm install --frozen-lockfile`;
      await $`pnpm --dir .kici install --frozen-lockfile`;
    }),
    step('lint', async ({ $ }) => {
      await $`mise run repo:lint`;
    }),
    step('test', async ({ $ }) => {
      await $`mise run repo:test`;
    }),
  ],
});

async function listFolders($: StepContext['$']) {
  const { stdout } = await $`git ls-tree -d --name-only HEAD experiments/`;
  return stdout.split('\n').filter(Boolean);
}

// One job runs all the experiments. KiCI 0.30.0 evaluates a matrix function without the
// repo files, and a job from `dynamicJob` loses its `init` and cannot upload an artifact.
const experiments = job('experiments', {
  runsOn,
  init: toolchain,
  steps: [
    step('tools', async ({ $ }) => {
      for (const folder of await listFolders($)) {
        await $`mise -C ${folder} trust`;
        await $`mise -C ${folder} install`;
      }
    }),
    ...['setup', 'lint', 'test', 'build'].map((task) =>
      step(task, async ({ $ }) => {
        for (const folder of await listFolders($)) {
          await $`mise -C ${folder} run ${task}`;
        }
      }),
    ),
    step('site', async ({ $, artifacts }) => {
      await $`mise run repo:site`;
      await artifacts.upload('site', ['_site']);
    }),
  ],
});

const publish = job('publish', {
  runsOn,
  needs: [repo, experiments],
  rules: [
    rule(
      'push to main',
      ({ event }) => isEventType(event, 'push') && event.payload.ref === 'refs/heads/main',
    ),
  ],
  // No `context`: it would give the key to the job before the rule runs, also for a pull request
  // from this repo.
  gitCredentials: {
    default: { kind: 'ssh', privateKeySecret: 'random-experiments-pages:PAGES_DEPLOY_KEY' },
  },
  // The agent image has Node.js for the script, but no ssh client.
  init: { apt: { packages: ['openssh-client'] } },
  steps: [
    step('publish', async ({ $, artifacts, repo }) => {
      if (!repo?.sha) throw new Error('The job has no checked-out commit');
      await artifacts.download('site');
      await repo.withWrite({ permissions: { contents: 'write' } }, async () => {
        await $`node scripts/publish-pages.mjs ${repo.identifier} ${repo.sha}`;
      });
    }),
  ],
});

export default workflow('ci', {
  on: [
    pr({ target: 'main', events: ['opened', 'synchronize', 'reopened'] }),
    push({ branches: ['main'] }),
  ],
  concurrency: {
    // A pull request to `main` presents the branch `main`, so a key from the branch would let it
    // cancel a publish. Other repos can share the groups, so the key names this repo.
    group: ({ event }) =>
      isEventType(event, 'pull_request')
        ? `random-experiments-pr-${event.payload.pull_request.number}`
        : 'random-experiments-push',
    cancelInProgress: true,
  },
  jobs: [repo, experiments, publish],
});
