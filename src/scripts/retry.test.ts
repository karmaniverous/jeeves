import { describe, expect, it, vi } from 'vitest';

import { retryAsync, retrySync } from './retry.js';

describe('retryAsync', () => {
  it(
    'rethrows a non-retryable error at once and the last error when attempts run out',
    {
      meta: {
        harm: 'unwanted-run',
        catches:
          'A failed step that must not be repeated runs again, or its failure is lost after the last attempt.',
      },
    },
    async () => {
      const fatal = vi.fn(() => Promise.reject(new Error('fatal')));
      await expect(
        retryAsync(fatal, { attempts: 5, isRetryable: () => false }),
      ).rejects.toThrow('fatal');
      expect(fatal).toHaveBeenCalledTimes(1);
      const flaky = vi.fn((a: number) =>
        Promise.reject(new Error(`try ${String(a)}`)),
      );
      await expect(retryAsync(flaky, { attempts: 2 })).rejects.toThrow('try 2');
    },
  );
});

describe('retrySync', () => {
  it(
    'retries synchronously and rethrows the last error',
    {
      meta: {
        harm: 'silent-failure',
        catches: 'A command that failed on every attempt counts as done.',
      },
    },
    () => {
      const sleeps: number[] = [];
      let n = 0;
      expect(
        retrySync(
          () => {
            if (++n < 2) throw new Error('busy');
            return n;
          },
          { attempts: 3, delayMs: () => 5, sleep: (ms) => sleeps.push(ms) },
        ),
      ).toBe(2);
      expect(sleeps).toEqual([5]);
      expect(() =>
        retrySync(
          () => {
            throw new Error('always');
          },
          { attempts: 2, sleep: () => undefined },
        ),
      ).toThrow('always');
    },
  );
});
