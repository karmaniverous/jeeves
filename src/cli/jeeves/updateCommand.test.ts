/**
 * Tests for `jeeves update` wiring: an explicit value wins, missing required
 * config fails before any change, and a dry run. Child processes are
 * faked; no OpenClaw is touched. The post-plugin steps are in
 * `updateCommand.steps.test.ts`, consumer config in
 * `updateCommand.consumers.test.ts`.
 */

import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_POST_PLUGIN_RESULT,
  useCommandTest,
} from './commandTestHarness.js';
import { fakeRunner, ok } from './plugins/fakePorts.js';
import { MissingPluginConfigError } from './plugins/pluginConfigResolve.js';
import type * as PluginDepsModule from './plugins/pluginDeps.js';
import {
  type CommandTestPorts,
  npmRecord,
  W,
  WPKG,
} from './plugins/workflowTestKit.js';
import type * as PostPluginModule from './postPluginSteps.js';
import { registerUpdateCommand } from './updateCommand.js';

const state = vi.hoisted((): CommandTestPorts => ({}));

vi.mock('./postPluginSteps.js', async (importOriginal) => ({
  ...(await importOriginal<typeof PostPluginModule>()),
  runPostPluginSteps: () => Promise.resolve(DEFAULT_POST_PLUGIN_RESULT),
}));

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

const installed = JSON.stringify([npmRecord(W, WPKG, '0.16.0')]);

describe('jeeves update (plugin config)', () => {
  const { paths, out, run, mutations } = useCommandTest(state, {
    prefix: 'jeeves-update-',
    register: registerUpdateCommand,
    command: 'update',
    baseArgs: ({ dir }) => ['-w', dir],
  });

  const script = (entries: Record<string, unknown>) => ({
    'openclaw --version': ok('OpenClaw 2026.9.6'),
    'openclaw config get plugins': ok(JSON.stringify({ entries })),
    'openclaw plugins inspect --all --json': ok(installed),
    [`npm view ${WPKG}`]: ok('"0.16.0"'),
    [`npm view ${WPKG}@0.16.0 jeeves.conversationHooks`]: ok(''),
    [`npm view ${WPKG}@0.16.0 jeeves.consumerConfig`]: ok(''),
  });

  it(
    'overwrites an existing value only when passed explicitly',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'A setting passed on the command line is ignored because one was there, and the update reports success.',
      },
    },
    async () => {
      state.fake = fakeRunner(
        script({
          [W]: { config: { configRoot: '/cfg', apiUrl: 'http://h:1' } },
        }),
      );
      await run('watcher', '--watcher-api-url', 'http://h:2');
      expect(state.temp?.batch()).toEqual([
        { path: `plugins.entries.${W}.config.apiUrl`, value: 'http://h:2' },
      ]);
    },
  );

  it(
    'fails before any change when required config is missing',
    {
      meta: {
        harm: 'broken-upgrade',
        catches:
          'An update installs plugins whose required settings are missing, so they stop working.',
      },
    },
    async () => {
      state.fake = fakeRunner(script({ [W]: { enabled: true } }));
      await expect(run()).rejects.toBeInstanceOf(MissingPluginConfigError);
      expect(mutations()).toEqual([]);
    },
  );

  it(
    'dry run prints the config and changes nothing',
    {
      meta: {
        harm: 'unwanted-run',
        catches:
          'update --dry-run changes the OpenClaw config or installs a plugin.',
      },
    },
    async () => {
      state.fake = fakeRunner(script({ [W]: { enabled: true } }));
      await run('-c', join(paths.dir, 'cfg'), '--dry-run');
      expect(mutations()).toEqual([]);
      expect(state.temp?.written).toEqual([]);
      expect(out).toContain(
        `  ${W}.apiUrl = "http://127.0.0.1:1936" (default; write)`,
      );
      expect(out).toContain('Dry run complete. Nothing was changed.');
    },
  );
});
