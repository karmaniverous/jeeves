import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { beforeEach, describe, expect, it } from 'vitest';

import { useTempDir } from '../../../test/tempDir.js';
import { failed, fakeRunner, fakeTempFiles } from './fakePorts.js';
import {
  createNodePrivateTempFiles,
  withPrivateTempFile,
} from './privateTempFile.js';

describe('withPrivateTempFile', () => {
  it(
    'restricts the directory before writing, then removes it',
    {
      meta: {
        harm: 'secrets',
        catches:
          'On Windows the file with the keys is written before other users are shut out.',
      },
    },
    async () => {
      const temp = fakeTempFiles();
      const order: string[] = [];
      const files = {
        ...temp.files,
        restrictDir: async (d: string) => {
          order.push('restrict');
          return temp.files.restrictDir(d);
        },
        writeNewFile: (p: string, c: string) => {
          order.push('write');
          temp.files.writeNewFile(p, c);
        },
      };
      const result = await withPrivateTempFile(
        files,
        'b.json',
        '[1]',
        (path) => {
          order.push('run');
          return Promise.resolve(path.replace(/\\/g, '/'));
        },
        () => undefined,
      );
      expect(result).toBe('/tmp/jeeves-1/b.json');
      expect(order).toEqual(['restrict', 'write', 'run']);
      expect(temp.removed).toEqual(['/tmp/jeeves-1']);
    },
  );

  it(
    'removes the directory when the callback throws',
    {
      meta: {
        harm: 'secrets',
        catches: 'A failed config write leaves the file with the keys on disk.',
      },
    },
    async () => {
      const temp = fakeTempFiles();
      await expect(
        withPrivateTempFile(
          temp.files,
          'b.json',
          'x',
          () => Promise.reject(new Error('boom')),
          () => undefined,
        ),
      ).rejects.toThrow('boom');
      expect(temp.removed).toEqual(['/tmp/jeeves-1']);
    },
  );
});

describe('createNodePrivateTempFiles', () => {
  let base: string;

  const tempDir = useTempDir('jeeves-ptf-');
  beforeEach(() => {
    base = tempDir();
  });

  it(
    'writes an owner-only file in a fresh directory and removes it',
    {
      meta: {
        harm: 'secrets',
        catches: 'Other users of the host can read the file with the keys.',
      },
    },
    async () => {
      const fake = fakeRunner();
      const files = createNodePrivateTempFiles(fake.runner, 'linux', base);
      let seen = '';
      let content = '';
      let modes: [number, number] = [0, 0];
      await withPrivateTempFile(
        files,
        'b.json',
        'secret',
        (path) => {
          seen = path;
          content = readFileSync(path, 'utf-8');
          modes = [
            statSync(path).mode & 0o777,
            statSync(join(path, '..')).mode & 0o777,
          ];
          return Promise.resolve();
        },
        () => undefined,
      );
      expect(content).toBe('secret');
      // POSIX permission bits are only meaningful off Windows.
      expect(process.platform === 'win32' || modes[0] === 0o600).toBe(true);
      expect(process.platform === 'win32' || modes[1] === 0o700).toBe(true);
      expect(seen.startsWith(join(base, 'jeeves-'))).toBe(true);
      expect(existsSync(join(seen, '..'))).toBe(false);
      expect(fake.calls).toEqual([]); // no icacls off Windows
    },
  );

  it(
    'runs icacls on Windows and reports its failure',
    {
      meta: {
        harm: 'secrets',
        catches:
          'On Windows other users are never shut out, and nothing warns about it.',
      },
    },
    async () => {
      const ok = fakeRunner();
      const dir = join(base, 'd');
      await expect(
        createNodePrivateTempFiles(ok.runner, 'win32', base).restrictDir(dir),
      ).resolves.toBeUndefined();
      expect(ok.calls[0].command).toBe('icacls');
      expect(ok.calls[0].args.slice(0, 3)).toEqual([
        dir,
        '/inheritance:r',
        '/grant:r',
      ]);

      const bad = fakeRunner({ icacls: failed('denied', 5) });
      await expect(
        createNodePrivateTempFiles(bad.runner, 'win32', base).restrictDir(dir),
      ).resolves.toMatch(/exited 5$/);

      const missing = createNodePrivateTempFiles(
        () => Promise.reject(new Error('spawn icacls ENOENT')),
        'win32',
        base,
      );
      await expect(missing.restrictDir(dir)).resolves.toBe(
        'spawn icacls ENOENT',
      );
    },
  );
});
