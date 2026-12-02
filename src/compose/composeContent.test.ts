/**
 * `composeContent` in both contexts against fixture packages: strings,
 * addressing (path, map, name-or-path rule), containment, uninstalled
 * packages, front matter, sections, file sources and option validation.
 *
 * @module
 */

import { symlinkSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { composeMarkdown } from '../content/composeMarkdown.js';
import {
  type ContentRecipe,
  fileSource,
  packageSource,
} from '../content/sources.js';
import { composeContent, resetComposeContent } from './composeContent.js';
import {
  createFixture,
  type Fixture,
  MAPPED,
  recordingLogger,
  SKILLS,
  skillText,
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

const CONTEXTS = ['runtime', 'build'] as const;
type Context = (typeof CONTEXTS)[number];

/** Evaluate in a context with the fixture's global root. */
function compose(recipe: ContentRecipe, context: Context): Promise<string> {
  return composeContent(recipe, {
    context,
    from: fx.from,
    globalRoot: fx.global,
    logger,
  });
}

/** Evaluate, or the error message when it throws. */
async function outcome(recipe: ContentRecipe, context: Context) {
  try {
    return await compose(recipe, context);
  } catch (error) {
    return (error as Error).message;
  }
}

describe.each(CONTEXTS)('composeContent (%s)', (context) => {
  /** Which copy of `@fixture/skills` the context reads. */
  const origin = context === 'runtime' ? 'global' : 'local';

  it('a recipe of strings equals composeMarkdown', async () => {
    const parts = ['\n# A\r\n\r\n', '', '  \nB\n\n\n'];
    expect(await compose(parts, context)).toBe(composeMarkdown(parts));
    expect(await compose([], context)).toBe('');
  });

  it('reads a path ref with front matter stripped', async () => {
    const text = await compose(
      [packageSource(SKILLS, 'skills/alpha/SKILL.md')],
      context,
    );
    expect(text.startsWith(`# Alpha (${origin})\n\nIntro.`)).toBe(true);
    expect(text).not.toContain('name: alpha');
  });

  it('reads references/ files like any other path', async () => {
    expect(
      await compose(
        [packageSource(SKILLS, 'skills/alpha/references/notes.md')],
        context,
      ),
    ).toBe(`Notes (${origin}).\n`);
  });

  it('a path ref and a map name resolve the same file', async () => {
    const recipe = (ref: string) => [
      packageSource(MAPPED, ref, { scope: 'local' }),
    ];
    expect(await compose(recipe('intro'), context)).toBe('Intro (local).\n');
    expect(await compose(recipe('content/intro.md'), context)).toBe(
      'Intro (local).\n',
    );
  });

  it.each([
    ['an unmapped name', SKILLS, 'alpha', 'no part "alpha" in jeeves.content'],
    ['a name a map lacks', MAPPED, 'nothing', 'no part "nothing"'],
    ['a mapped file that is gone', MAPPED, 'gone', 'gone.md not found'],
    ['a missing path', SKILLS, 'skills/beta/SKILL.md', 'not found'],
    [
      'a name ending in .md read as a path',
      SKILLS,
      'alpha.md',
      'alpha.md not found',
    ],
    [
      'an uninstalled package',
      '@fixture/absent',
      'x',
      '@fixture/absent is not installed',
    ],
    ['a .. path', SKILLS, '../outside.md', 'leaves the package'],
    ['a mapped .. path', MAPPED, 'escape', 'leaves the package'],
    ['an absolute path', SKILLS, '/etc/passwd', 'absolute path'],
    ['a mapped absolute path', MAPPED, 'absolute', 'absolute path'],
    ['a mapped drive path', MAPPED, 'driveAbsolute', 'absolute path'],
    ['a mapped number', MAPPED, 'notAString', 'no part "notAString"'],
    ['a mapped empty path', MAPPED, 'empty', 'no part "empty"'],
    ['an inherited member', MAPPED, 'toString', 'no part "toString"'],
    [
      'a name with a map that is not an object',
      '@fixture/odd-map',
      '0',
      'no part "0"',
    ],
  ])('%s is a missing part', async (_, pkg, ref, why) => {
    const thrown = await outcome(
      [packageSource(pkg, ref, { onMissing: 'throw' })],
      context,
    );
    expect(thrown).toContain(why);
  });

  it('a .. path that stays inside the package is allowed', async () => {
    expect(
      await compose(
        [packageSource(SKILLS, 'skills/x/../alpha/references/notes.md')],
        context,
      ),
    ).toBe(`Notes (${origin}).\n`);
  });

  it('rejects a link that leaves the package', async () => {
    // A junction needs no privilege on Windows; elsewhere it is a symlink.
    symlinkSync(
      join(fx.app, 'node_modules'),
      join(fx.app, 'node_modules/@fixture/skills/linked'),
      'junction',
    );
    expect(
      await outcome(
        [
          packageSource(SKILLS, 'linked/outside.md', {
            onMissing: 'throw',
            scope: 'local',
          }),
        ],
        context,
      ),
    ).toContain('links outside the package');
  });

  it.each([
    // Level 1: everything below the front matter.
    ['Alpha (ORIGIN)', undefined],
    [
      'Usage',
      '## Usage ##\n\nUse it.\n\n```md\n# Not a heading\n## Usage\n```\n\n### Detail\n\nDetail text.\n',
    ],
    ['Detail', '### Detail\n\nDetail text.\n'],
    ['Limits', '## Limits\n\nNone.\n'],
  ])('select.heading "%s"', async (heading, expected) => {
    const text = await compose(
      [
        packageSource(SKILLS, 'skills/alpha/SKILL.md', {
          select: { heading: heading.replace('ORIGIN', origin) },
        }),
      ],
      context,
    );
    const wholeBody = composeMarkdown([
      skillText(origin).split('\n').slice(4).join('\n'),
    ]);
    expect(text).toBe(expected ?? wholeBody);
  });

  it.each(['Not a heading', 'usage', 'Usage ##', 'Missing'])(
    'select.heading "%s" is a missing part',
    async (heading) => {
      expect(
        await outcome(
          [
            packageSource(SKILLS, 'skills/alpha/SKILL.md', {
              select: { heading },
              onMissing: 'throw',
            }),
          ],
          context,
        ),
      ).toContain(`no heading "${heading}"`);
    },
  );

  it('reads a file source relative to the package root of from', async () => {
    const recipe = [fileSource('content/local.md'), 'Tail.'];
    expect(await compose(recipe, context)).toBe('Local part.\n\nTail.\n');
    const absolute = fileSource(join(fx.app, 'content/local.md'));
    expect(await compose([absolute], context)).toBe('Local part.\n');
  });

  it('accepts from as a file URL or a path', async () => {
    for (const from of [fx.from, join(fx.app, 'src', 'index.js'), fx.app])
      expect(
        await composeContent([fileSource('content/local.md')], {
          context,
          from,
        }),
      ).toBe('Local part.\n');
  });

  it('rejects invalid options and parts', async () => {
    const bad = (options: unknown) =>
      composeContent([], options as Parameters<typeof composeContent>[1]);
    await expect(bad({ context: 'later', from: fx.from })).rejects.toThrow(
      /composeContent: context/,
    );
    await expect(bad({ context, from: '' })).rejects.toThrow(/from/);
    await expect(bad(undefined)).rejects.toThrow(/^composeContent: options:/);
    await expect(bad({ context, from: fx.from, logger: {} })).rejects.toThrow(
      /logger needs info and warn/,
    );
    await expect(
      composeContent([{ kind: 'url' } as never], { context, from: fx.from }),
    ).rejects.toThrow(/part 0/);
  });
});
