/**
 * `composeContent` at runtime: global before local, the freshness cache, a
 * changed map, each `onMissing` mode and its logs, and the size cap.
 *
 * @module
 */

import { utimesSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { type ContentRecipe, packageSource } from '../content/sources.js';
import { composeContent, resetComposeContent } from './composeContent.js';
import { MAX_PART_BYTES } from './readPart.js';
import {
  createFixture,
  type Fixture,
  MAPPED,
  recordingLogger,
  SKILLS,
} from './testFixtures.js';

let fx: Fixture;
let logger: ReturnType<typeof recordingLogger>;

beforeEach(() => {
  fx = createFixture();
  logger = recordingLogger();
  resetComposeContent({
    env: {},
    execPath: join(fx.root, 'no-node', 'node'),
    platform: 'linux',
    npmRootGlobal: () => Promise.resolve(undefined),
  });
});
afterEach(() => {
  fx.remove();
});

const run = (recipe: ContentRecipe) =>
  composeContent(recipe, {
    context: 'runtime',
    from: fx.from,
    globalRoot: fx.global,
    logger,
  });

const notes = (scope?: 'global' | 'local') =>
  packageSource(SKILLS, 'skills/alpha/references/notes.md', { scope });

describe('composeContent (runtime)', () => {
  it('global wins over local; scope overrides', async () => {
    expect(await run([notes()])).toBe('Notes (global).\n');
    expect(await run([notes('local')])).toBe('Notes (local).\n');
    expect(await run([notes('global')])).toBe('Notes (global).\n');
    expect(
      await run([
        packageSource(MAPPED, 'content/intro.md', { scope: 'global' }),
      ]),
    ).toBe('');
  });

  it('a package only installed locally is found from from', async () => {
    fx.write('app/node_modules/@fixture/local-only/package.json', '{}');
    fx.write('app/node_modules/@fixture/local-only/a.md', 'A.\n');
    expect(await run([packageSource('@fixture/local-only', 'a.md')])).toBe(
      'A.\n',
    );
    await expect(
      run([
        packageSource('@fixture/local-only', 'a.md', {
          scope: 'global',
          onMissing: 'throw',
        }),
      ]),
    ).rejects.toThrow(/local-only is not installed/);
  });

  it('re-reads a changed file and serves an unchanged one from cache', async () => {
    const file = join(
      fx.global,
      '@fixture/skills/skills/alpha/references/notes.md',
    );
    // Whole seconds, so restoring a time is exact on every file system.
    const t0 = new Date(1_700_000_000_000);
    const t1 = new Date(1_700_000_005_000);
    utimesSync(file, t0, t0);
    expect(await run([notes()])).toBe('Notes (global).\n');
    // Same size and mtime: the cached text is served.
    fx.write(
      'global/@fixture/skills/skills/alpha/references/notes.md',
      'Notes (GLOBAL).\n',
    );
    utimesSync(file, t0, t0);
    expect(await run([notes()])).toBe('Notes (global).\n');
    // A new mtime: re-read.
    utimesSync(file, t0, t1);
    expect(await run([notes()])).toBe('Notes (GLOBAL).\n');
    // A new size: re-read.
    fx.write(
      'global/@fixture/skills/skills/alpha/references/notes.md',
      'Notes v3.\n',
    );
    utimesSync(file, t0, t1);
    expect(await run([notes()])).toBe('Notes v3.\n');
  });

  it('follows a changed map', async () => {
    const intro = packageSource(MAPPED, 'intro');
    expect(await run([intro])).toBe('Intro (global).\n');
    fx.write(
      'global/@fixture/mapped/package.json',
      JSON.stringify({
        name: MAPPED,
        jeeves: { content: { intro: 'content/intro-v3.md' } },
      }),
    );
    fx.write('global/@fixture/mapped/content/intro-v3.md', 'Intro v3.\n');
    expect(await run([intro])).toBe('Intro v3.\n');
  });

  it("'omit' (default) leaves the part out, warning once when it goes and once when it returns", async () => {
    const part = packageSource(MAPPED, 'gone');
    expect(await run(['A', part, 'B'])).toBe('A\n\nB\n');
    expect(await run(['A', part, 'B'])).toBe('A\n\nB\n');
    expect(logger.warns).toEqual([
      expect.stringMatching(
        /@fixture\/mapped "gone" is missing: .*gone\.md not found; left out$/,
      ),
    ]);
    fx.write('global/@fixture/mapped/content/gone.md', 'Back.\n');
    expect(await run(['A', part, 'B'])).toBe('A\n\nBack.\n\nB\n');
    expect(await run([part])).toBe('Back.\n');
    expect(logger.warns).toHaveLength(2);
    expect(logger.warns[1]).toBe(
      'jeeves content: @fixture/mapped "gone" is back',
    );
  });

  it("'fallback' uses its text, logged once at info when it goes and when it returns", async () => {
    const part = packageSource(MAPPED, 'gone', {
      onMissing: 'fallback',
      fallback: 'Fallback.\n',
    });
    expect(await run([part])).toBe('Fallback.\n');
    expect(await run([part])).toBe('Fallback.\n');
    expect(logger.warns).toEqual([]);
    expect(
      logger.infos.filter((m) => m.includes('using its fallback')),
    ).toHaveLength(1);
    fx.write('global/@fixture/mapped/content/gone.md', 'Back.\n');
    expect(await run([part])).toBe('Back.\n');
    expect(logger.infos.at(-1)).toBe(
      'jeeves content: @fixture/mapped "gone" is back',
    );
  });

  it("'fallback' for a rejected path still warns", async () => {
    const part = packageSource(MAPPED, 'escape', {
      onMissing: 'fallback',
      fallback: 'F',
    });
    expect(await run([part])).toBe('F\n');
    expect(logger.warns).toEqual([
      expect.stringContaining(
        'leaves the package; rejected; using its fallback',
      ),
    ]);
  });

  it("'throw' fails every time", async () => {
    const part = packageSource(MAPPED, 'gone', { onMissing: 'throw' });
    await expect(run([part])).rejects.toThrow(/"gone" is missing/);
    await expect(run([part])).rejects.toThrow(/"gone" is missing/);
    expect(logger.warns).toEqual([]);
  });

  it('a file over 256 KiB is a missing part with its own warning', async () => {
    fx.write('global/@fixture/skills/big.md', 'x'.repeat(MAX_PART_BYTES + 1));
    fx.write('global/@fixture/skills/edge.md', 'y'.repeat(MAX_PART_BYTES));
    expect(await run([packageSource(SKILLS, 'big.md')])).toBe('');
    expect(logger.warns).toEqual([
      expect.stringContaining(`over the ${String(MAX_PART_BYTES)}-byte cap`),
    ]);
    expect(await run([packageSource(SKILLS, 'edge.md')])).toHaveLength(
      MAX_PART_BYTES + 1,
    );
  });

  it('a directory is not a part', async () => {
    fx.write('global/@fixture/skills/dir.md/x', '');
    await expect(
      run([packageSource(SKILLS, 'dir.md', { onMissing: 'throw' })]),
    ).rejects.toThrow(/dir\.md is not a file/);
  });

  it('an unreadable package.json is a missing part', async () => {
    fx.write('global/@fixture/mapped/package.json', '{ not json');
    await expect(
      run([packageSource(MAPPED, 'intro', { onMissing: 'throw' })]),
    ).rejects.toThrow(/package\.json is unreadable/);
  });
});
