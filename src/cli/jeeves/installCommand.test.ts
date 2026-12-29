/**
 * Tests for `jeeves install --content-only`. Child processes are faked; no
 * OpenClaw is touched.
 */

import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { useCommandTest } from './commandTestHarness.js';
import { registerInstallCommand } from './installCommand.js';
import { fakeRunner } from './plugins/fakePorts.js';
import type * as PluginDepsModule from './plugins/pluginDeps.js';
import { type CommandTestPorts } from './plugins/workflowTestKit.js';
import type * as PostPluginModule from './postPluginSteps.js';

const state = vi.hoisted((): CommandTestPorts => ({}));
const postPluginSteps = vi.hoisted(() => vi.fn());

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
  runPostPluginSteps: postPluginSteps,
}));

describe('jeeves install --content-only', () => {
  const { paths, run } = useCommandTest(state, {
    prefix: 'jeeves-install-',
    register: registerInstallCommand,
    command: 'install',
    baseArgs: ({ ws }) => ['-w', ws],
  });
  it(
    'renders content without touching OpenClaw',
    {
      meta: {
        harm: 'unwanted-run',
        catches:
          'install --content-only still installs plugins, patches OpenClaw or changes its config.',
      },
    },
    async () => {
      state.fake = fakeRunner();
      const cfg = join(paths.dir, 'cfg');
      await run('-c', cfg, '--content-only');
      expect(existsSync(join(paths.ws, 'SOUL.md'))).toBe(true);
      expect(existsSync(join(cfg, 'jeeves-core', 'config.json'))).toBe(true);
      expect(state.fake.calls).toEqual([]);
      expect(postPluginSteps).not.toHaveBeenCalled();
    },
  );
});
