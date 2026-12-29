/**
 * Lock acquisition races that cannot be staged with real files: the holder
 * releasing between our `mkdir` and `stat`, another process re-taking a
 * stale lock during a takeover, and unexpected `mkdir`/`stat` errors.
 */

import * as fs from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useTempDir } from '../test/tempDir.js';

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof fs>();
  return {
    ...actual,
    mkdirSync: vi.fn(actual.mkdirSync),
    rmSync: vi.fn(actual.rmSync),
    statSync: vi.fn(actual.statSync),
  };
});

const { withFileLock } = await import('./fileLock.js');

const errno = (code: string) => Object.assign(new Error(code), { code });
const eexist = () => {
  throw errno('EEXIST');
};
const real = await vi.importActual<typeof fs>('node:fs');
/** A real `Stats` whose `mtimeMs` is `ageMs` in the past. */
const statAged = (ageMs: number): fs.Stats =>
  Object.assign(real.statSync(import.meta.dirname), {
    mtimeMs: Date.now() - ageMs,
  });
const oldStat = () => statAged(10_000);
const freshStat = () => statAged(0);

describe('withFileLock races', () => {
  let target: string;
  const tempDir = useTempDir('jeeves-filelock-race-');
  beforeEach(() => {
    target = join(tempDir(), 'config.json');
  });
  afterEach(() => {
    vi.mocked(fs.mkdirSync).mockReset();
    vi.mocked(fs.rmSync).mockReset();
    vi.mocked(fs.statSync).mockReset();
    vi.restoreAllMocks();
  });

  it(
    'never removes a lock another process re-took before the takeover',
    {
      meta: {
        harm: 'data-loss',
        catches:
          'Two processes that find the same old lock both take it and overwrite each other.',
      },
    },
    async () => {
      vi.mocked(fs.mkdirSync).mockImplementationOnce(eexist);
      vi.mocked(fs.statSync)
        .mockImplementationOnce(oldStat)
        .mockImplementationOnce(freshStat);
      const fn = vi.fn();
      await expect(withFileLock(target, fn, 1_000)).rejects.toMatchObject({
        code: 'ELOCKED',
      });
      // Only the takeover guard is removed, never the lock itself.
      expect(vi.mocked(fs.rmSync).mock.calls).toEqual([
        [`${target}.lock.takeover`, { recursive: true, force: true }],
      ]);
      expect(fn).not.toHaveBeenCalled();
    },
  );
});
