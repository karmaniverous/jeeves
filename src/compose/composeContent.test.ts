/**
 * `composeContent` never reads outside a package.
 *
 * @module
 */

import { symlinkSync } from 'node:fs';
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

/** Evaluate with the fixture's global root. */
function compose(recipe: ContentRecipe): Promise<string> {
  return composeContent(recipe, {
    context: 'runtime',
    from: fx.from,
    globalRoot: fx.global,
    logger,
  });
}

describe('composeContent', () => {
  it.each([
    ['a .. path', SKILLS, '../outside.md', 'leaves the package'],
    ['a mapped drive path', MAPPED, 'driveAbsolute', 'absolute path'],
  ])(
    'refuses %s',
    {
      meta: {
        harm: 'access',
        catches:
          "A package's content map can name a file outside the package, which is then served to anyone who reads the text.",
      },
    },
    async (_, pkg, ref, why) => {
      await expect(
        compose([packageSource(pkg, ref, { onMissing: 'throw' })]),
      ).rejects.toThrow(why);
    },
  );

  it(
    'rejects a link that leaves the package',
    {
      meta: {
        harm: 'access',
        catches:
          'A link inside a package leads to a file outside it, which is then served to anyone who reads the text.',
      },
    },
    async () => {
      // A junction needs no privilege on Windows; elsewhere it is a symlink.
      symlinkSync(
        join(fx.app, 'node_modules'),
        join(fx.app, 'node_modules/@fixture/skills/linked'),
        'junction',
      );
      await expect(
        compose([
          packageSource(SKILLS, 'linked/outside.md', {
            onMissing: 'throw',
            scope: 'local',
          }),
        ]),
      ).rejects.toThrow('links outside the package');
    },
  );
});
