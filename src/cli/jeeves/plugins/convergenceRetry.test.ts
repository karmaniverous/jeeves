import { describe, expect, it } from 'vitest';

import { CommandFailedError } from './commandRunner.js';
import { withConvergenceRetry } from './convergenceRetry.js';

const OPENCLAW_REFUSAL =
  'Cannot edit retained config at "plugins.entries.jeeves-meta-openclaw.config". Plugin "jeeves-meta-openclaw" data/settings upgrade is unfinished: The configured plugin package is missing or has not converged. Your existing data and settings have been kept. Run "openclaw doctor --fix" to retry the upgrade.';

describe('withConvergenceRetry', () => {
  it(
    'fails naming the plugin once the budget is spent',
    {
      meta: {
        harm: 'outage',
        catches:
          'A plugin that never gets ready keeps the install waiting forever.',
      },
    },
    async () => {
      const slept: number[] = [];
      const refusal = new CommandFailedError('openclaw config set', {
        exitCode: 1,
        stdout: '',
        stderr: OPENCLAW_REFUSAL,
      });
      await expect(
        withConvergenceRetry(() => Promise.reject(refusal), {
          sleep: (ms) => {
            slept.push(ms);
            return Promise.resolve();
          },
          log: () => undefined,
          policy: { initialDelayMs: 1_000, maxDelayMs: 2_000, budgetMs: 5_000 },
        }),
      ).rejects.toThrow(
        /after 5s: plugin\(s\) jeeves-meta-openclaw have not finished converging/,
      );
      expect(slept).toEqual([1_000, 2_000, 2_000]);
    },
  );
});
