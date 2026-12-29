import { describe, expect, it } from 'vitest';

import { summarizePatchRun } from './patchRunner.js';

describe('summarizePatchRun', () => {
  it(
    'reports failed when any patch is not-found or error',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'A new OpenClaw that no longer has the patched code counts as patched.',
      },
    },
    () => {
      expect(
        summarizePatchRun([{ name: 'a', status: 'not-found', message: 'x' }])
          .failed,
      ).toBe(true);
      expect(
        summarizePatchRun([{ name: 'a', status: 'error', message: 'x' }])
          .failed,
      ).toBe(true);
    },
  );
});
