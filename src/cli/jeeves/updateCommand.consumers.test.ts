/**
 * Tests for `jeeves update` and consumer config (spec 5.8): the existing
 * slice is validated against the new version's schema (a failure writes
 * nothing), dropped fields get a notice, new defaults are filled, and a
 * re-run writes nothing. Child processes are faked; parent config files are
 * real temp files.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import {
  consumerScript,
  DEFAULT_POST_PLUGIN_RESULT,
  SERVER_DECLARATION,
  serverConfigPath,
  useCommandTest,
  writeServerConfig,
} from './commandTestHarness.js';
import { ConsumerConfigError } from './plugins/consumers/consumerError.js';
import { fakeRunner } from './plugins/fakePorts.js';
import type * as PluginDepsModule from './plugins/pluginDeps.js';
import { type CommandTestPorts, S } from './plugins/workflowTestKit.js';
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

describe('jeeves update (consumer config)', () => {
  const { paths, out, run, mutations } = useCommandTest(state, {
    prefix: 'jeeves-update-consumers-',
    register: registerUpdateCommand,
    command: 'update',
    baseArgs: ({ dir }) => [S, '-w', dir],
  });
  const cfg = () => join(paths.dir, 'cfg');
  const file = () => serverConfigPath(cfg());
  const backups = () =>
    readdirSync(join(cfg(), 'jeeves-server')).filter((f) =>
      f.startsWith('config.json.bak-'),
    );
  const entries = { [S]: { config: { configRoot: '', pluginKey: 'pk-1' } } };
  const withRoot = () => ({
    [S]: { config: { ...entries[S].config, configRoot: cfg() } },
  });

  it('fails naming the field, writing nothing, when the slice no longer matches the schema', async () => {
    writeServerConfig(cfg(), {
      consumers: { [S]: { key: 'pk-1', scope: 'write', $secrets: ['key'] } },
    });
    const before = readFileSync(file(), 'utf-8');
    state.fake = fakeRunner(consumerScript(withRoot()));
    const error: unknown = await run().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConsumerConfigError);
    expect(String(error)).toContain(`consumers.${S} in ${file()}`);
    expect(String(error)).toContain(`  - consumers.${S}.scope: `);
    expect(String(error)).not.toContain('pk-1');
    expect(readFileSync(file(), 'utf-8')).toBe(before);
    expect(backups()).toEqual([]);
    expect(mutations()).toEqual([]);
  });

  it('leaves a field the new declaration dropped in place, with a notice, and fills new defaults', async () => {
    writeServerConfig(cfg(), {
      consumers: { [S]: { key: 'pk-1', legacy: true, $secrets: ['key'] } },
    });
    const declaration = {
      ...SERVER_DECLARATION,
      schema: { ...SERVER_DECLARATION.schema, additionalProperties: true },
    };
    state.fake = fakeRunner(consumerScript(withRoot(), declaration));
    await run();
    expect(JSON.parse(readFileSync(file(), 'utf-8'))).toEqual({
      consumers: {
        [S]: { key: 'pk-1', legacy: true, $secrets: ['key'], scope: 'all' },
      },
    });
    expect(out.join('\n')).toContain(
      `Notice: consumers.${S}.legacy in ${file()} is not declared by`,
    );
  });

  it('writes nothing on a re-run with everything in step', async () => {
    writeServerConfig(cfg(), {
      consumers: { [S]: { key: 'pk-1', scope: 'all', $secrets: ['key'] } },
    });
    const before = readFileSync(file(), 'utf-8');
    state.fake = fakeRunner(consumerScript(withRoot()));
    await run();
    expect(readFileSync(file(), 'utf-8')).toBe(before);
    expect(backups()).toEqual([]);
    expect(out.join('\n')).not.toContain('Restart jeeves-server');
  });
});
