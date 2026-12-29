import { describe, expect, it } from 'vitest';

import type { SkillsFolders } from './skillsFolders.js';
import {
  inferMode,
  installChange,
  type SkillsContext,
  uninstallChange,
} from './skillsModel.js';

const folders: SkillsFolders = {
  general: '/pkg/skills/general',
  openclaw: '/pkg/skills/openclaw',
  selfHosted: '/pkg/skills/self-hosted',
};

const OLD = '/old/node_modules/@karmaniverous/jeeves';
const staleGeneral = `${OLD}/skills/general`;

/** Pre-0.16 entries: another install's, and the running package's own. */
const legacySkills = `${OLD}/skills`;

const MANAGED = [folders.general, folders.openclaw];
const SELF_HOSTED = [folders.general, folders.openclaw, folders.selfHosted];

const ctx = (extraDirs?: string[]): SkillsContext => ({
  folders,
  config: extraDirs ? { load: { extraDirs } } : {},
});

/** The change that sets `extraDirs` to `value`. */
const setTo = (value: string[]) => ({
  sets: [{ path: 'skills.load.extraDirs', value }],
  unsets: [],
});

describe('inferMode', () => {
  it(
    'never flips mode on an update (managed stays managed)',
    {
      meta: {
        harm: 'access',
        catches:
          'An update gives a managed instance the skills that are only for people who run their own.',
      },
    },
    () => {
      expect(inferMode(ctx(['/other/entry', ...MANAGED]))).toBe('managed');
    },
  );
});

describe('installChange', () => {
  it(
    'replaces a stale entry in place (e.g. after an nvm/Node change)',
    {
      meta: {
        harm: 'broken-upgrade',
        catches:
          'After a change of the Node version the skills still point to the deleted install.',
      },
    },
    () => {
      expect(
        installChange(ctx([staleGeneral, folders.openclaw]), 'managed'),
      ).toEqual(setTo(MANAGED));
    },
  );

  it(
    'migrates a pre-0.16 managed wiring: skills/ becomes general and openclaw',
    {
      meta: {
        harm: 'broken-upgrade',
        catches:
          'An update from before 0.16 leaves the skills pointing to a folder that no longer holds any.',
      },
    },
    () => {
      expect(
        installChange(ctx(['/alice/skills', legacySkills]), 'managed'),
      ).toEqual(setTo(['/alice/skills', ...MANAGED]));
    },
  );

  it(
    "preserves other users' entries and their order",
    {
      meta: {
        harm: 'data-loss',
        catches:
          "An install removes the user's own skills folders from the config.",
      },
    },
    () => {
      expect(
        installChange(
          ctx(['/alice/skills', staleGeneral, '/bob/skills']),
          'managed',
        ),
      ).toEqual(
        setTo([
          '/alice/skills',
          folders.general,
          '/bob/skills',
          folders.openclaw,
        ]),
      );
    },
  );
});

describe('uninstallChange', () => {
  it(
    "removes only this package's entries and nothing else",
    {
      meta: {
        harm: 'data-loss',
        catches:
          "An uninstall removes the user's own skills folders from the config.",
      },
    },
    () => {
      expect(uninstallChange(ctx(['/alice/skills', ...SELF_HOSTED]))).toEqual(
        setTo(['/alice/skills']),
      );
    },
  );

  it(
    "keeps the user's other skills settings",
    {
      meta: {
        harm: 'data-loss',
        catches:
          "An uninstall removes the user's other settings beside the skills folders.",
      },
    },
    () => {
      expect(
        uninstallChange({
          folders,
          config: { load: { extraDirs: SELF_HOSTED, watch: false } },
        }),
      ).toEqual({ sets: [], unsets: ['skills.load.extraDirs'] });
    },
  );
});
