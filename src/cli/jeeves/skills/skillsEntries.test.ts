/**
 * Tests for `skillsEntries`: which `skills.load.extraDirs` entries are this
 * package's (the running package's folders, an old install's copies, and
 * the pre-0.16 `skills/` and `skills-self-hosted/` entries), on POSIX and
 * Windows paths.
 */

import { describe, expect, it } from 'vitest';

import { foldersOf, isOwnEntry, samePath } from './skillsEntries.js';
import type { SkillsFolders } from './skillsFolders.js';

const posixFolders: SkillsFolders = {
  general: '/pkg/skills/general',
  openclaw: '/pkg/skills/openclaw',
  selfHosted: '/pkg/skills/self-hosted',
};

const PKG_WIN =
  'C:\\ProgramData\\nvm\\v24.22.2\\node_modules\\@karmaniverous\\jeeves';
const winFolders: SkillsFolders = {
  general: `${PKG_WIN}\\skills\\general`,
  openclaw: `${PKG_WIN}\\skills\\openclaw`,
  selfHosted: `${PKG_WIN}\\skills\\self-hosted`,
};
const OLD_WIN =
  'C:\\ProgramData\\nvm\\v22.1.0\\node_modules\\@karmaniverous\\jeeves';
const OLD_POSIX = '/old/node_modules/@karmaniverous/jeeves';

describe('samePath', () => {
  it.each([
    ['/a/b', '/a/b/', true],
    ['C:\\a\\b', 'C:/a/b', true],
    ['C:\\a\\b\\', 'C:/a/b', true],
    ['/a/b', '/a/bc', false],
  ])('%s vs %s: %s', (a, b, same) => {
    expect(samePath(a, b)).toBe(same);
  });
});

describe('foldersOf', () => {
  it.each([
    [
      'the running package (POSIX)',
      posixFolders,
      '/pkg/skills/openclaw',
      ['openclaw'],
    ],
    [
      'the running package (Windows)',
      winFolders,
      `${PKG_WIN}\\skills\\self-hosted\\`,
      ['selfHosted'],
    ],
    [
      'an old install (POSIX)',
      posixFolders,
      `${OLD_POSIX}/skills/general/`,
      ['general'],
    ],
    [
      'an old install (Windows)',
      winFolders,
      `${OLD_WIN}\\skills\\openclaw`,
      ['openclaw'],
    ],
    [
      'pre-0.16 skills/ of an old install (Windows)',
      winFolders,
      `${OLD_WIN}\\skills`,
      ['general', 'openclaw'],
    ],
    [
      'pre-0.16 skills-self-hosted/ (Windows)',
      winFolders,
      `${OLD_WIN}\\skills-self-hosted\\`,
      ['selfHosted'],
    ],
    [
      'pre-0.16 skills/ of the running package',
      posixFolders,
      '/pkg/skills',
      ['general', 'openclaw'],
    ],
    [
      'pre-0.16 skills-self-hosted/ of the running package (Windows)',
      winFolders,
      `${PKG_WIN}\\skills-self-hosted`,
      ['selfHosted'],
    ],
  ] as const)('%s', (_case, folders, entry, expected) => {
    expect(foldersOf(entry, folders)).toEqual(expected);
    expect(isOwnEntry(entry, folders)).toBe(true);
  });

  it.each([
    ['another skills folder', '/alice/skills'],
    [
      'jeeves-scripts-core skills',
      '/scripts/node_modules/@karmaniverous/jeeves-scripts-core/skills',
    ],
    [
      'another package named like ours',
      'C:\\x\\node_modules\\@karmaniverous\\jeeves-tools\\skills',
    ],
    ['a sibling folder of ours', '/pkg/skills/general-extra'],
  ])('leaves %s alone', (_case, entry) => {
    expect(foldersOf(entry, posixFolders)).toEqual([]);
    expect(isOwnEntry(entry, posixFolders)).toBe(false);
  });
});
