/**
 * Tests for what `jeeves install` does after plugins: how it calls the
 * shared post-plugin steps (their ordering, skipping and failure handling
 * are unit-tested in `postPluginSteps.test.ts`), the restart notice, the
 * exit code, and the bootstrap size report. Child processes are faked.
 */

import { existsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_POST_PLUGIN_RESULT,
  serverPluginScript,
  useCommandTest,
} from './commandTestHarness.js';
import { registerInstallCommand } from './installCommand.js';
import { fakeRunner } from './plugins/fakePorts.js';
import type * as PluginDepsModule from './plugins/pluginDeps.js';
import { type CommandTestPorts, S } from './plugins/workflowTestKit.js';
import type * as PostPluginModule from './postPluginSteps.js';

const state = vi.hoisted((): CommandTestPorts => ({}));
const postMock = vi.hoisted(() => vi.fn());

vi.mock('./plugins/pluginDeps.js', async (importOriginal) => {
  const actual = await importOriginal<typeof PluginDepsModule>();
  const { createConsumerSliceWriter } =
    await import('./plugins/consumers/sliceWrite.js');
  const { nodeReadTextFile } =
    await import('./plugins/consumers/parentConfig.js');
  const { commandWorkflowDeps } = await import('./plugins/workflowTestKit.js');
  return {
    ...actual,
    createPluginWorkflowDeps: (dryRun: boolean) =>
      commandWorkflowDeps(
        state,
        createConsumerSliceWriter(),
        nodeReadTextFile,
        dryRun,
      ),
  };
});

vi.mock('./postPluginSteps.js', async (importOriginal) => ({
  ...(await importOriginal<typeof PostPluginModule>()),
  runPostPluginSteps: postMock,
}));

describe('jeeves install (post-plugin steps)', () => {
  const { paths, out, run } = useCommandTest(state, {
    prefix: 'jeeves-install-steps-',
    register: registerInstallCommand,
    command: 'install',
    baseArgs: ({ ws, dir }) => ['server', '-w', ws, '-c', join(dir, 'cfg')],
  });

  // The server plugin is current and fully configured, so plugins change
  // nothing and only the post-plugin steps can.
  beforeEach(() => {
    postMock.mockReset().mockResolvedValue(DEFAULT_POST_PLUGIN_RESULT);
    state.fake = fakeRunner(
      serverPluginScript(
        {
          [S]: {
            config: {
              configRoot: resolve(join(paths.dir, 'cfg')),
              apiUrl: 'http://127.0.0.1:1934',
              pluginKey: 'kept-seed',
            },
          },
        },
        true,
      ),
    );
  });

  it(
    'finishes its work and exits non-zero when a step fails',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'install exits with 0 although the dist patch or the skills step failed.',
      },
    },
    async () => {
      postMock.mockResolvedValue({ failed: true, distChanged: false });
      await run();
      expect(existsSync(join(paths.ws, 'SOUL.md'))).toBe(true);
      expect(out.some((l) => l.startsWith('Bootstrap files'))).toBe(true);
      expect(process.exitCode).toBe(1);
    },
  );

  it(
    'prints the bootstrap report, and --strict fails on a near-limit file',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'install --strict exits with 0 although a file is about to be cut off.',
      },
    },
    async () => {
      await run();
      expect(out.some((l) => l.startsWith('Bootstrap files'))).toBe(true);
      expect(process.exitCode).toBeUndefined();

      writeFileSync(join(paths.ws, 'MEMORY.md'), 'x'.repeat(19_000));
      await run('--strict');
      expect(out.some((l) => l.includes('MEMORY.md: 19000 / 20000'))).toBe(
        true,
      );
      expect(process.exitCode).toBe(1);
    },
  );
});
