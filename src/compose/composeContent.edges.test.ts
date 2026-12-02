/**
 * `composeContent` edges: the default console logger, a missing file
 * source, `from` outside any package, and a part file that can't be read.
 *
 * @module
 */

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type * as FsPromises from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const readFileMock = vi.hoisted(() => ({ fail: false }));
vi.mock('node:fs/promises', async (importOriginal) => {
  const real = await importOriginal<typeof FsPromises>();
  return {
    ...real,
    readFile: (...args: Parameters<typeof real.readFile>) =>
      readFileMock.fail
        ? Promise.reject(new Error('EACCES'))
        : real.readFile(...args),
  };
});

const { fileSource } = await import('../content/sources.js');
const { composeContent, resetComposeContent } =
  await import('./composeContent.js');

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'jeeves-edges-'));
  readFileMock.fail = false;
  resetComposeContent({
    env: {},
    execPath: join(dir, 'no-node', 'node'),
    platform: 'linux',
    npmRootGlobal: () => Promise.resolve(undefined),
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(dir, { recursive: true, force: true });
});

describe('composeContent edges', () => {
  it('logs to the console by default', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const from = join(dir, 'index.js');
    await composeContent([fileSource(join(dir, 'a.md'))], {
      context: 'runtime',
      from,
    });
    expect(warn).toHaveBeenCalledWith(
      expect.stringMatching(
        /^jeeves content: file .*a\.md is missing: .*not found; left out$/,
      ),
    );
    await composeContent(
      [fileSource(join(dir, 'b.md'), { onMissing: 'fallback', fallback: 'F' })],
      { context: 'runtime', from },
    );
    expect(info).toHaveBeenCalledWith(
      expect.stringContaining('using its fallback'),
    );
  });

  it('names a file source and its heading in messages', async () => {
    writeFileSync(join(dir, 'a.md'), '# A\n');
    await expect(
      composeContent(
        [fileSource(join(dir, 'a.md'), { select: { heading: 'B' } })],
        { context: 'build', from: dir },
      ),
    ).rejects.toThrow(
      /^jeeves content: file .*a\.md # B is missing: no heading "B"/,
    );
  });

  it('resolves a relative file source beside from outside any package', async () => {
    // The temp folder has no package.json at or above it on a normal host.
    writeFileSync(join(dir, 'a.md'), 'A\n');
    const from = pathToFileURL(join(dir, 'index.js')).href;
    expect(
      await composeContent([fileSource('a.md')], { context: 'build', from }),
    ).toBe('A\n');
  });

  it('a file that cannot be read is a missing part (a fault)', async () => {
    writeFileSync(join(dir, 'a.md'), 'A\n');
    readFileMock.fail = true;
    const logger = { info: vi.fn(), warn: vi.fn() };
    expect(
      await composeContent(
        [
          fileSource(join(dir, 'a.md'), {
            onMissing: 'fallback',
            fallback: 'F',
          }),
        ],
        { context: 'runtime', from: dir, logger },
      ),
    ).toBe('F\n');
    expect(logger.warn).toHaveBeenCalledWith(
      expect.stringContaining('a.md is unreadable; using its fallback'),
    );
  });
});
