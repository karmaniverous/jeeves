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
    ['another skills folder', '/alice/skills'],
    [
      'another package named like ours',
      'C:\\x\\node_modules\\@karmaniverous\\jeeves-tools\\skills',
    ],
    ['a sibling folder of ours', '/pkg/skills/general-extra'],
  ])(
    'leaves %s alone',
    {
      meta: {
        harm: 'data-loss',
        catches:
          'A skills folder of the user or of another package is taken for ours and removed from the config.',
      },
    },
    (_case, entry) => {
      expect(foldersOf(entry, posixFolders)).toEqual([]);
      expect(isOwnEntry(entry, posixFolders)).toBe(false);
    },
  );
});
