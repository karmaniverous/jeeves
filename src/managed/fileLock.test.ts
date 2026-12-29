import { existsSync, mkdirSync, utimesSync } from 'node:fs';
import { join } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useTempDir } from '../test/tempDir.js';
import { withFileLock } from './fileLock.js';

/** Long enough that a lock made by a test doesn't go stale while it runs. */
const STALE_MS = 30_000;

describe('withFileLock', () => {
  let testDir: string;
  let target: string;

  const tempDir = useTempDir('jeeves-filelock-');
  beforeEach(() => {
    testDir = tempDir();
    target = join(testDir, 'config.json');
  });

  it(
    'fails fast with ELOCKED while held',
    {
      meta: {
        harm: 'data-loss',
        catches:
          'Two processes change the same file at once, and one change is lost.',
      },
    },
    async () => {
      let release: (() => void) | undefined;
      const outer = withFileLock(target, async () => {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
      });
      await vi.waitFor(
        () => {
          expect(release).toBeTypeOf('function');
        },
        { timeout: 10_000 },
      );

      const fn = vi.fn();
      await expect(withFileLock(target, fn)).rejects.toMatchObject({
        code: 'ELOCKED',
      });
      expect(fn).not.toHaveBeenCalled();

      release?.();
      await outer;
      await withFileLock(target, fn);
      expect(fn).toHaveBeenCalledTimes(1);
    },
  );

  it(
    'takes over a stale lock',
    {
      meta: {
        harm: 'outage',
        catches:
          'After a crash the lock stays forever, and nothing can be saved until someone deletes it.',
      },
    },
    async () => {
      const lockPath = `${target}.lock`;
      mkdirSync(lockPath);
      const old = new Date(Date.now() - 2 * STALE_MS);
      utimesSync(lockPath, old, old);

      const fn = vi.fn();
      await withFileLock(target, fn, STALE_MS);
      expect(fn).toHaveBeenCalledTimes(1);
      expect(existsSync(lockPath)).toBe(false);
      expect(existsSync(`${lockPath}.takeover`)).toBe(false);
    },
  );
});
