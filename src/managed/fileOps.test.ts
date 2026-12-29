import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useTempDir } from '../test/tempDir.js';

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal();
  const mod = actual as Record<string, unknown>;
  return Object.assign({}, mod, {
    renameSync: vi.fn(mod.renameSync as typeof renameSync),
  });
});

import { atomicWrite } from './fileOps.js';

describe('atomicWrite', () => {
  let testDir: string;

  const tempDir = useTempDir('jeeves-fileops-test-');
  beforeEach(() => {
    testDir = tempDir();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it(
    'gives up after max retries and cleans up temp file',
    {
      meta: {
        harm: 'silent-failure',
        catches: 'A file that could not be written is reported as written.',
      },
    },
    () => {
      const filePath = join(testDir, 'target.txt');
      writeFileSync(filePath, 'original');

      const renamedTemps: string[] = [];
      vi.mocked(renameSync).mockImplementation(
        (src: Parameters<typeof renameSync>[0]) => {
          renamedTemps.push(String(src));
          throw Object.assign(new Error('EPERM'), { code: 'EPERM' });
        },
      );

      expect(() => {
        atomicWrite(filePath, 'new content');
      }).toThrow('EPERM');

      expect(renamedTemps).toHaveLength(3);
      expect(new Set(renamedTemps).size).toBe(1);
      expect(existsSync(renamedTemps[0])).toBe(false);
      expect(readFileSync(filePath, 'utf-8')).toBe('original');
    },
  );
});
