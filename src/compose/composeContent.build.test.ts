/**
 * `composeContent` at build: only the building package's own dependencies,
 * and a missing part fails.
 *
 * @module
 */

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
let npmCalls: number;

beforeEach(() => {
  fx = createFixture();
  logger = recordingLogger();
  npmCalls = 0;
  resetComposeContent({
    env: { JEEVES_GLOBAL_ROOT: join(fx.root, 'global') },
    execPath: join(fx.root, 'global', 'bin', 'node.exe'),
    platform: 'win32',
    npmRootGlobal: () => {
      npmCalls++;
      return Promise.resolve(join(fx.root, 'global'));
    },
  });
  fx.write('global/@fixture/global-only/package.json', '{}');
  fx.write('global/@fixture/global-only/a.md', 'A.\n');
});
afterEach(() => {
  fx.remove();
});

const build = (recipe: ContentRecipe) =>
  composeContent(recipe, {
    context: 'build',
    from: fx.from,
    globalRoot: fx.global,
    logger,
  });

describe('composeContent (build)', () => {
  it(
    'never reads global installs',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'A build takes in the text of whatever version is installed on the machine instead of the pinned one.',
      },
    },
    async () => {
      await expect(
        build([packageSource('@fixture/global-only', 'a.md')]),
      ).rejects.toThrow(/@fixture\/global-only is not installed/);
      expect(
        await build([
          packageSource(SKILLS, 'skills/alpha/references/notes.md'),
        ]),
      ).toBe('Notes (local).\n');
      expect(npmCalls).toBe(0);
      expect(logger.infos).toEqual([]);
    },
  );

  it(
    "'omit' (the default) fails the build",
    {
      meta: {
        harm: 'silent-failure',
        catches: 'A plugin is built and released without a part of its text.',
      },
    },
    async () => {
      await expect(build([packageSource(MAPPED, 'gone')])).rejects.toThrow(
        /jeeves content: @fixture\/mapped "gone" is missing/,
      );
    },
  );
});
