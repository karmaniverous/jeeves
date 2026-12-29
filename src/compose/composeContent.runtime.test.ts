/**
 * `composeContent` at runtime: the freshness cache, and a missing part and
 * its logs.
 *
 * @module
 */

import { utimesSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { type ContentRecipe, packageSource } from '../content/sources.js';
import { composeContent, resetComposeContent } from './composeContent.js';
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

const notes = () => packageSource(SKILLS, 'skills/alpha/references/notes.md');

describe('composeContent (runtime)', () => {
  it(
    're-reads a changed file and serves an unchanged one from cache',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'A running service keeps serving the old text after a package update.',
      },
    },
    async () => {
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
    },
  );

  it(
    "'omit' (default) leaves the part out, warning once when it goes and once when it returns",
    {
      meta: {
        harm: 'silent-failure',
        catches: 'A missing part of the rules is left out without a warning.',
      },
    },
    async () => {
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
    },
  );
});
