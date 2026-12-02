/**
 * Tests for `executePlan`'s consumer steps (slice write, manifest check)
 * and for a dry run, which prints every step and changes nothing.
 */

import { describe, expect, it } from 'vitest';

import type { SliceFileWrite } from './consumers/sliceWrite.js';
import { executePlan } from './executePlan.js';
import { fakeRunner, fakeTempFiles, ok } from './fakePorts.js';

type Context = Parameters<typeof executePlan>[1];

/**
 * Execution context with inert defaults and a captured log.
 *
 * @param over - Overrides.
 * @returns The context and its log lines.
 */
function setup(over: Partial<Context> = {}): { ctx: Context; log: string[] } {
  const log: string[] = [];
  return {
    log,
    ctx: {
      runner: fakeRunner().runner,
      fs: {
        isDirectory: () => false,
        readPackageName: () => undefined,
        removeDir: () => undefined,
      },
      tempFiles: fakeTempFiles().files,
      consumerSlices: () => Promise.reject(new Error('no slice write')),
      readTextFile: () => undefined,
      log: (l) => log.push(l),
      dryRun: false,
      ...over,
    },
  };
}

describe('executePlan (consumer steps, dry run)', () => {
  it('writes consumer slices through the writer and logs no secret', async () => {
    const writes: SliceFileWrite[] = [];
    const write: SliceFileWrite = {
      path: '/cfg/jeeves-server/config.json',
      parent: 'server',
      changes: [{ consumerId: 'c-openclaw', next: { key: 's3cr3t' } }],
      set: ['consumers.c-openclaw: key (secret)'],
    };
    const { ctx, log } = setup({
      consumerSlices: (w) => {
        writes.push(w);
        return Promise.resolve('/cfg/jeeves-server/config.json.bak-1');
      },
    });
    await executePlan([{ kind: 'consumerSliceWrite', write }], ctx);
    expect(writes).toEqual([write]);
    expect(log).toEqual([
      'set consumers.c-openclaw in /cfg/jeeves-server/config.json (values not shown; backup: /cfg/jeeves-server/config.json.bak-1)',
    ]);
  });

  it('runs the manifest check and logs it', async () => {
    const fake = fakeRunner({
      'openclaw plugins inspect --all --json': ok(
        JSON.stringify([
          {
            plugin: {
              id: 'c-openclaw',
              configJsonSchema: { properties: { pluginKey: {} } },
            },
          },
        ]),
      ),
    });
    const { ctx, log } = setup({ runner: fake.runner });
    await executePlan(
      [
        {
          kind: 'consumerManifestCheck',
          pluginId: 'c-openclaw',
          fields: ['pluginKey'],
        },
      ],
      ctx,
    );
    expect(log).toEqual([
      'c-openclaw: openclaw.plugin.json declares pluginKey',
    ]);
  });

  it('dry run never calls the runner', async () => {
    const fake = fakeRunner();
    const temp = fakeTempFiles();
    const { ctx, log } = setup({
      runner: fake.runner,
      tempFiles: temp.files,
      dryRun: true,
      sleep: () => Promise.reject(new Error('must not sleep')),
    });
    await executePlan(
      [
        {
          kind: 'exec',
          command: 'openclaw',
          args: ['plugins', 'uninstall', 'a-openclaw', '--force'],
        },
        { kind: 'migrationSweep' },
        { kind: 'configSetBatch', ops: [{ path: 'x.y', value: 1 }] },
        { kind: 'repairAfterUninstall', before: {}, pluginIds: ['a-openclaw'] },
        {
          kind: 'consumerSliceWrite',
          write: {
            path: '/s.json',
            parent: 'server',
            changes: [{ consumerId: 'c', next: { key: 'k3y' } }],
            set: ['consumers.c: key (secret)'],
          },
        },
        { kind: 'consumerManifestCheck', pluginId: 'c', fields: ['pluginKey'] },
      ],
      ctx,
    );
    expect(fake.calls).toEqual([]);
    expect(temp.written).toEqual([]);
    expect(log.slice(0, 4)).toEqual([
      '[dry-run] openclaw plugins uninstall a-openclaw --force',
      '[dry-run] openclaw plugins inspect --all --json (lets OpenClaw clear pending plugin migrations)',
      '[dry-run] openclaw config set --batch-file <private temp file>',
      '[dry-run]   batch file content: [{"path":"x.y","value":1}]',
    ]);
    expect(log.slice(-3)).toEqual([
      '[dry-run] set in /s.json (values not shown; backup /s.json.bak-<timestamp> first, then atomic write):',
      '[dry-run]   consumers.c: key (secret)',
      "[dry-run] check c's openclaw.plugin.json configSchema declares pluginKey (after install; skipped under --dry-run)",
    ]);
    expect(log.join('\n')).not.toContain('k3y');
  });
});
