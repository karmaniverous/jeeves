/**
 * Tests for `jeeves install` writing a consumer's slice of its parent's
 * config (spec 5.8): the slice and its secret on both ends, the file format
 * and backup, the order around the install, the manifest check, and no
 * secret in any output. Child processes are faked; parent config files are
 * real temp files.
 */

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import {
  consumerScript,
  DEFAULT_POST_PLUGIN_RESULT,
  serverConfigPath,
  useCommandTest,
  writeServerConfig,
} from './commandTestHarness.js';
import { registerInstallCommand } from './installCommand.js';
import { ConsumerConfigError } from './plugins/consumers/consumerError.js';
import { fakeRunner } from './plugins/fakePorts.js';
import type * as PluginDepsModule from './plugins/pluginDeps.js';
import type * as SecretsModule from './plugins/secrets.js';
import { type CommandTestPorts, S } from './plugins/workflowTestKit.js';
import type * as PostPluginModule from './postPluginSteps.js';

const SEED = 'c0ffee'.repeat(10) + 'c0ff';

const state = vi.hoisted((): CommandTestPorts => ({}));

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

vi.mock('./plugins/secrets.js', async (importOriginal) => ({
  ...(await importOriginal<typeof SecretsModule>()),
  generateSecret: () => SEED,
}));

vi.mock('./postPluginSteps.js', async (importOriginal) => ({
  ...(await importOriginal<typeof PostPluginModule>()),
  runPostPluginSteps: () => Promise.resolve(DEFAULT_POST_PLUGIN_RESULT),
}));

const KEY_PATH = `plugins.entries.${S}.config.pluginKey`;

describe('jeeves install (consumer config)', () => {
  const { paths, out, run, mutations } = useCommandTest(state, {
    prefix: 'jeeves-install-consumers-',
    register: registerInstallCommand,
    command: 'install',
    baseArgs: ({ ws }) => ['server', '-w', ws],
  });
  const cfg = () => join(paths.dir, 'cfg');
  const file = () => serverConfigPath(cfg());
  const onDisk = (): unknown => JSON.parse(readFileSync(file(), 'utf-8'));
  const slice = () =>
    (onDisk() as { consumers?: Record<string, unknown> }).consumers?.[S];
  const batches = () =>
    (state.temp?.written ?? []).map((w) => JSON.parse(w.content) as unknown);
  const soul = () => existsSync(join(paths.ws, 'SOUL.md'));

  it('writes the slice (default, generated key, $secrets) in the file format, backs it up, and sets the plugin key after the install', async () => {
    writeServerConfig(cfg(), {});
    writeFileSync(file(), '{\r\n    "port": 1934,\r\n    "keys": {}\r\n}\r\n');
    state.fake = fakeRunner(consumerScript());
    await run('-c', cfg());
    const expected = {
      port: 1934,
      keys: {},
      consumers: { [S]: { scope: 'all', key: SEED, $secrets: ['key'] } },
    };
    expect(readFileSync(file(), 'utf-8')).toBe(
      JSON.stringify(expected, null, 4).replace(/\n/g, '\r\n') + '\r\n',
    );
    const backups = readdirSync(join(cfg(), 'jeeves-server')).filter((f) =>
      f.startsWith('config.json.bak-'),
    );
    expect(backups).toHaveLength(1);
    expect(batches()).toHaveLength(2);
    expect(batches()[1]).toEqual([{ path: KEY_PATH, value: SEED }]);
    const lines = state.fake.lines();
    const install = lines.findIndex((l) => l.includes(' plugins install '));
    const lastSet = lines
      .map((l) => l.includes(' config set '))
      .lastIndexOf(true);
    expect(install).toBeGreaterThanOrEqual(0);
    expect(lastSet).toBeGreaterThan(install);
    const printed = out.join('\n');
    expect(printed).not.toContain(SEED);
    expect(lines.join('\n')).not.toContain(SEED);
    expect(printed).toContain(`${S}.pluginKey = <redacted> (generated; write)`);
    expect(printed).toContain('Restart jeeves-server to apply it.');
  });

  it("copies the plugin's existing key into the slice and leaves keys._plugin alone", async () => {
    writeServerConfig(cfg(), { keys: { _plugin: 'pk-9f3a' } });
    state.fake = fakeRunner(
      consumerScript({ [S]: { config: { pluginKey: 'pk-9f3a' } } }),
    );
    await run('-c', cfg());
    expect(onDisk()).toEqual({
      keys: { _plugin: 'pk-9f3a' },
      consumers: { [S]: { scope: 'all', key: 'pk-9f3a', $secrets: ['key'] } },
    });
    expect(batches()).toHaveLength(1);
    expect(JSON.stringify(batches())).not.toContain('pluginKey');
    expect(out.join('\n')).not.toContain('pk-9f3a');
  });

  it('fails before any change when the plugin and slice keys differ, naming no key', async () => {
    writeServerConfig(cfg(), { consumers: { [S]: { key: 'slice-seed' } } });
    const before = readFileSync(file(), 'utf-8');
    state.fake = fakeRunner(
      consumerScript({ [S]: { config: { pluginKey: 'plugin-seed' } } }),
    );
    const error: unknown = await run('-c', cfg()).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConsumerConfigError);
    expect(String(error)).not.toMatch(/slice-seed|plugin-seed/);
    expect(readFileSync(file(), 'utf-8')).toBe(before);
    expect(mutations()).toEqual([]);
    expect(soul()).toBe(false);
  });

  it('--plugin-config under the consumer section writes one seed to both ends (Q15)', async () => {
    writeServerConfig(cfg(), { consumers: { [S]: { key: 'slice-seed' } } });
    state.fake = fakeRunner(
      consumerScript({ [S]: { config: { pluginKey: 'plugin-seed' } } }),
    );
    const input = join(paths.dir, 'plugins.json');
    writeFileSync(input, JSON.stringify({ [S]: { pluginKey: 'given-seed' } }));
    await run('-c', cfg(), '--plugin-config', input);
    expect(slice()).toEqual({
      key: 'given-seed',
      scope: 'all',
      $secrets: ['key'],
    });
    expect(batches().at(-1)).toEqual([{ path: KEY_PATH, value: 'given-seed' }]);
    expect(out.join('\n')).not.toMatch(/given-seed|slice-seed|plugin-seed/);
  });

  it('dry run prints the slice write and the skipped manifest check, and changes nothing', async () => {
    writeServerConfig(cfg(), { port: 1 });
    const before = readFileSync(file(), 'utf-8');
    state.fake = fakeRunner(consumerScript());
    await run('-c', cfg(), '--dry-run');
    expect(readFileSync(file(), 'utf-8')).toBe(before);
    expect(mutations()).toEqual([]);
    expect(state.temp?.written).toEqual([]);
    const printed = out.join('\n');
    expect(printed).toContain(
      `[dry-run]   consumers.${S}: scope (default), key (secret)`,
    );
    expect(printed).toContain(
      `[dry-run] check ${S}'s openclaw.plugin.json configSchema declares pluginKey (after install; skipped under --dry-run)`,
    );
    expect(printed).not.toContain(SEED);
  });

  it('fails after the install when the manifest lacks the field: the slice stays, no plugin secret is written', async () => {
    writeServerConfig(cfg(), {});
    state.fake = fakeRunner(
      consumerScript(undefined, undefined, ['configRoot', 'apiUrl']),
    );
    await expect(run('-c', cfg())).rejects.toThrow(
      /does not declare pluginKey/,
    );
    expect(slice()).toMatchObject({ key: SEED });
    expect(batches()).toHaveLength(1);
    expect(JSON.stringify(batches())).not.toContain(SEED);
  });

  it('never overwrites a ${VAR} key in the slice', async () => {
    const ref = '$' + '{SERVER_PLUGIN_KEY}';
    writeServerConfig(cfg(), { consumers: { [S]: { key: ref } } });
    state.fake = fakeRunner(
      consumerScript({ [S]: { config: { pluginKey: 'pk' } } }),
    );
    await run('-c', cfg());
    expect(slice()).toEqual({ key: ref, scope: 'all', $secrets: ['key'] });
    expect(out.join('\n')).toContain('is not a literal seed');
  });
});
