/**
 * `readPart`: front matter stripped, a section selected, the size cap at
 * its edge, containment by real path, non-files, and the cache only when
 * asked for.
 *
 * @module
 */

import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { clearPartCache, MAX_PART_BYTES, readPart } from './readPart.js';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'jeeves-read-'));
  clearPartCache();
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const file = (name: string, text: string) => {
  const path = join(dir, name);
  writeFileSync(path, text);
  return path;
};

describe('readPart', () => {
  it('strips front matter and selects a section', async () => {
    const path = file('a.md', '---\nx: 1\n---\n# A\na\n# B\nb\n');
    expect(await readPart({ file: path, cached: false })).toBe(
      '# A\na\n# B\nb\n',
    );
    expect(await readPart({ file: path, heading: 'B', cached: false })).toBe(
      '# B\nb\n',
    );
    expect(await readPart({ file: path, heading: 'C', cached: false })).toEqual(
      {
        missing: `no heading "C" in ${path}`,
      },
    );
  });

  it('reads a file at the cap; one byte over is a fault', async () => {
    const read = (size: number) =>
      readPart({ file: file('big.md', 'x'.repeat(size)), cached: false });
    expect(await read(MAX_PART_BYTES)).toHaveLength(MAX_PART_BYTES);
    expect(await read(MAX_PART_BYTES + 1)).toEqual({
      missing: expect.stringContaining('-byte cap') as string,
      fault: true,
    });
  });

  it('a missing file or a folder is missing, not a fault', async () => {
    mkdirSync(join(dir, 'd.md'));
    expect(
      await readPart({ file: join(dir, 'none.md'), cached: false }),
    ).toEqual({
      missing: `${join(dir, 'none.md')} not found`,
    });
    expect(await readPart({ file: join(dir, 'd.md'), cached: false })).toEqual({
      missing: `${join(dir, 'd.md')} is not a file`,
    });
  });

  it('a path inside `within` that links outside it is rejected', async () => {
    mkdirSync(join(dir, 'pkg'));
    mkdirSync(join(dir, 'elsewhere'));
    writeFileSync(join(dir, 'elsewhere', 'out.md'), 'O\n');
    // A junction needs no privilege on Windows; elsewhere it is a symlink.
    symlinkSync(join(dir, 'elsewhere'), join(dir, 'pkg', 'link'), 'junction');
    const linked = join(dir, 'pkg', 'link', 'out.md');
    expect(
      await readPart({ file: linked, within: join(dir, 'pkg'), cached: false }),
    ).toEqual({
      missing: `${linked} links outside the package; rejected`,
      fault: true,
    });
  });

  it('caches only when asked', async () => {
    const path = file('c.md', 'one\n');
    const t = new Date(1_700_000_000_000);
    utimesSync(path, t, t);
    expect(await readPart({ file: path, cached: true })).toBe('one\n');
    writeFileSync(path, 'two\n');
    utimesSync(path, t, t);
    expect(await readPart({ file: path, cached: true })).toBe('one\n');
    expect(await readPart({ file: path, cached: false })).toBe('two\n');
  });
});
