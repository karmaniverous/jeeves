import { globSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const skills = join(import.meta.dirname, '..', '..', 'skills');

describe('shipped skills', () => {
  it.each(globSync('**/SKILL.md', { cwd: skills }))(
    '%s can be loaded',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'A skill with broken front matter, or in a folder too deep for OpenClaw to search, is skipped without a word.',
      },
    },
    (file) => {
      const text = readFileSync(join(skills, file), 'utf8');
      const frontmatter: unknown = parse(
        /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(text)?.[1] ?? '',
      );
      expect(frontmatter).toEqual(
        expect.objectContaining({
          name: basename(dirname(file)),
          description: expect.stringMatching(/\S/) as unknown,
        }),
      );
      // `<group>/<skill>` or `<group>/<folder>/<skill>` (OpenClaw 2026.9.6).
      expect(dirname(file).split(/[\\/]/).length).toBeLessThanOrEqual(3);
    },
  );
});
