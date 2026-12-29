/**
 * Tests for `skillsEntries`: which `skills.load.extraDirs` entries are not
 * this package's.
 */

import { describe, expect, it } from 'vitest';

import { foldersOf, isOwnEntry } from './skillsEntries.js';
import type { SkillsFolders } from './skillsFolders.js';

const posixFolders: SkillsFolders = {
  general: '/pkg/skills/general',
  openclaw: '/pkg/skills/openclaw',
  selfHosted: '/pkg/skills/self-hosted',
};

describe('foldersOf', () => {
  it.each([
    [
      "a folder of the user's own",
      '/home/me/@karmaniverous/jeeves/skills/general',
    ],
    ['a sibling folder of ours', '/pkg/skills/general-extra'],
  ])(
    'leaves %s alone',
    {
      meta: {
        harm: 'data-loss',
        catches:
          'A skills folder of the user is taken for ours and removed from the config.',
      },
    },
    (_case, entry) => {
      expect(foldersOf(entry, posixFolders)).toEqual([]);
      expect(isOwnEntry(entry, posixFolders)).toBe(false);
    },
  );
});
