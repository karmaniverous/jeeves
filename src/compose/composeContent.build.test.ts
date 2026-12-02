/**
 * `composeContent` at build: only the building package's own dependencies,
 * no cache, a missing part fails unless it has a fallback.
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
  it('never reads global installs', async () => {
    await expect(
      build([packageSource('@fixture/global-only', 'a.md')]),
    ).rejects.toThrow(/@fixture\/global-only is not installed/);
    expect(
      await build([packageSource(SKILLS, 'skills/alpha/references/notes.md')]),
    ).toBe('Notes (local).\n');
    expect(npmCalls).toBe(0);
    expect(logger.infos).toEqual([]);
  });

  it("scope 'global' is the escape hatch", async () => {
    expect(
      await build([
        packageSource('@fixture/global-only', 'a.md', { scope: 'global' }),
      ]),
    ).toBe('A.\n');
  });

  it("'omit' (the default) fails the build", async () => {
    await expect(build([packageSource(MAPPED, 'gone')])).rejects.toThrow(
      /jeeves content: @fixture\/mapped "gone" is missing/,
    );
  });

  it("'fallback' still applies", async () => {
    expect(
      await build([
        packageSource(MAPPED, 'gone', { onMissing: 'fallback', fallback: 'F' }),
      ]),
    ).toBe('F\n');
    expect(logger.infos).toEqual([
      expect.stringContaining('using its fallback'),
    ]);
  });

  it('reads every time (no cache)', async () => {
    const part = packageSource(SKILLS, 'skills/alpha/references/notes.md');
    const file = join(
      fx.app,
      'node_modules/@fixture/skills/skills/alpha/references/notes.md',
    );
    const t0 = new Date(1_700_000_000_000);
    utimesSync(file, t0, t0);
    expect(await build([part])).toBe('Notes (local).\n');
    fx.write(
      'app/node_modules/@fixture/skills/skills/alpha/references/notes.md',
      'Notes (LOCAL).\n',
    );
    utimesSync(file, t0, t0);
    expect(await build([part])).toBe('Notes (LOCAL).\n');
  });
});
