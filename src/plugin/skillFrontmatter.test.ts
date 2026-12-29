import { describe, expect, it } from 'vitest';

import { validateSkillFrontmatter } from './skillFrontmatter.js';

describe('validateSkillFrontmatter', () => {
  it.each([
    ['# No frontmatter', 'missing YAML frontmatter'],
    ['---\ndescription: x\n---\n', 'missing "name"'],
    ['---\nname: x\n---\n', 'missing "description"'],
    ['---\nname: x\ndescription: >\n---\n', 'missing "description"'],
  ])(
    'rejects %j',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'A skill without a name or a description passes the check, and OpenClaw never loads it.',
      },
    },
    (content, message) => {
      expect(() => validateSkillFrontmatter(content)).toThrow(message);
    },
  );
});
