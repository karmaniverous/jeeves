/**
 * Tests for the log of `executePlan`'s consumer slice write.
 */

import { describe, expect, it } from 'vitest';

import type { SliceFileWrite } from './consumers/sliceWrite.js';
import { executePlan } from './executePlan.js';
import { fakeRunner, fakeTempFiles } from './fakePorts.js';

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

describe('executePlan (consumer steps)', () => {
  it(
    'writes consumer slices through the writer and logs no secret',
    {
      meta: {
        harm: 'secrets',
        catches:
          "The install log shows the key written to the server's config.",
      },
    },
    async () => {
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
    },
  );
});
