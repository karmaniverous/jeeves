import { describe, expect, it } from 'vitest';

import type { SkillsFolders } from './skillsFolders.js';
import {
  inferMode,
  installChange,
  resolveModeFlag,
  type SkillsContext,
  statusLines,
  uninstallChange,
} from './skillsModel.js';

const folders: SkillsFolders = {
  general: '/pkg/skills/general',
  openclaw: '/pkg/skills/openclaw',
  selfHosted: '/pkg/skills/self-hosted',
};

const OLD = '/old/node_modules/@karmaniverous/jeeves';
const staleGeneral = `${OLD}/skills/general`;
const staleSelfHosted = `${OLD}/skills/self-hosted`;

/** Pre-0.16 entries: another install's, and the running package's own. */
const legacySkills = `${OLD}/skills`;
const legacySelfHosted = `${OLD}/skills-self-hosted`;
const ownLegacySkills = '/pkg/skills';
const ownLegacySelfHosted = '/pkg/skills-self-hosted';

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

const NO_CHANGE = { sets: [], unsets: [] };

describe('resolveModeFlag', () => {
  it('resolves --managed', () => {
    expect(resolveModeFlag(true, false)).toBe('managed');
  });

  it('resolves --self-hosted', () => {
    expect(resolveModeFlag(false, true)).toBe('selfHosted');
  });

  it('returns undefined with neither flag', () => {
    expect(resolveModeFlag(false, false)).toBeUndefined();
  });

  it('throws when both flags are given', () => {
    expect(() => resolveModeFlag(true, true)).toThrow(
      '--managed and --self-hosted cannot both be given',
    );
  });
});

describe('inferMode', () => {
  it('is self-hosted on a fresh install (nothing wired)', () => {
    expect(inferMode(ctx())).toBe('selfHosted');
  });

  it('is managed when general and openclaw are wired without self-hosted', () => {
    expect(inferMode(ctx(MANAGED))).toBe('managed');
  });

  it('is self-hosted when the self-hosted folder is wired', () => {
    expect(inferMode(ctx(SELF_HOSTED))).toBe('selfHosted');
  });

  it('is self-hosted when a stale self-hosted copy is wired', () => {
    expect(inferMode(ctx([staleSelfHosted]))).toBe('selfHosted');
  });

  it.each([
    ['managed', [legacySkills], 'managed'],
    ['self-hosted', [legacySkills, legacySelfHosted], 'selfHosted'],
    ['self-hosted, own package', [ownLegacySelfHosted], 'selfHosted'],
  ] as const)('reads a pre-0.16 %s wiring', (_case, extraDirs, mode) => {
    expect(inferMode(ctx([...extraDirs]))).toBe(mode);
  });

  it('never flips mode on an update (managed stays managed)', () => {
    expect(inferMode(ctx(['/other/entry', ...MANAGED]))).toBe('managed');
  });
});

describe('installChange', () => {
  it('fresh install, self-hosted: adds all three folders', () => {
    expect(installChange(ctx(), 'selfHosted')).toEqual(setTo(SELF_HOSTED));
  });

  it('fresh install, --managed: adds general and openclaw only', () => {
    expect(installChange(ctx(), 'managed')).toEqual(setTo(MANAGED));
  });

  it('second install (already wired): nothing to change', () => {
    expect(installChange(ctx(SELF_HOSTED), 'selfHosted')).toEqual(NO_CHANGE);
  });

  it('managed, already wired: nothing to change', () => {
    expect(installChange(ctx(MANAGED), 'managed')).toEqual(NO_CHANGE);
  });

  it('self-hosted -> --managed: removes the self-hosted entry', () => {
    expect(installChange(ctx(SELF_HOSTED), 'managed')).toEqual(setTo(MANAGED));
  });

  it('managed -> --self-hosted: adds the self-hosted folder', () => {
    expect(installChange(ctx(MANAGED), 'selfHosted')).toEqual(
      setTo(SELF_HOSTED),
    );
  });

  it('adds a missing folder after the wired ones', () => {
    expect(installChange(ctx([folders.general]), 'managed')).toEqual(
      setTo(MANAGED),
    );
  });

  it('replaces a stale entry in place (e.g. after an nvm/Node change)', () => {
    expect(
      installChange(ctx([staleGeneral, folders.openclaw]), 'managed'),
    ).toEqual(setTo(MANAGED));
  });

  it('replaces a stale self-hosted entry in place in self-hosted mode', () => {
    expect(installChange(ctx([staleSelfHosted]), 'selfHosted')).toEqual(
      setTo([folders.selfHosted, folders.general, folders.openclaw]),
    );
  });

  it('migrates a pre-0.16 managed wiring: skills/ becomes general and openclaw', () => {
    expect(
      installChange(ctx(['/alice/skills', legacySkills]), 'managed'),
    ).toEqual(setTo(['/alice/skills', ...MANAGED]));
  });

  it('migrates a pre-0.16 self-hosted wiring in place', () => {
    expect(
      installChange(
        ctx([ownLegacySkills, '/bob/skills', ownLegacySelfHosted]),
        'selfHosted',
      ),
    ).toEqual(
      setTo([
        folders.general,
        folders.openclaw,
        '/bob/skills',
        folders.selfHosted,
      ]),
    );
  });

  it('drops a pre-0.16 self-hosted entry when moving to managed', () => {
    expect(
      installChange(ctx([legacySkills, legacySelfHosted]), 'managed'),
    ).toEqual(setTo(MANAGED));
  });

  it('wires each folder once when old and new entries both stand for it', () => {
    expect(
      installChange(ctx([legacySkills, ...SELF_HOSTED]), 'selfHosted'),
    ).toEqual(setTo(SELF_HOSTED));
  });

  it("preserves other users' entries and their order", () => {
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
  });
});

describe('uninstallChange', () => {
  it("removes only this package's entries and nothing else", () => {
    expect(uninstallChange(ctx(['/alice/skills', ...SELF_HOSTED]))).toEqual(
      setTo(['/alice/skills']),
    );
  });

  it('unsets extraDirs (not []) when it would empty the array', () => {
    const context: SkillsContext = {
      folders,
      config: { load: { extraDirs: SELF_HOSTED, otherKey: 'kept' } },
    };
    expect(uninstallChange(context)).toEqual({
      sets: [],
      unsets: ['skills.load.extraDirs'],
    });
  });

  it('unsets skills.load when extraDirs was all it held', () => {
    const context: SkillsContext = {
      folders,
      config: { load: { extraDirs: MANAGED } },
    };
    expect(uninstallChange(context)).toEqual({
      sets: [],
      unsets: ['skills.load'],
    });
  });

  it('is empty when nothing of this package is wired', () => {
    expect(uninstallChange(ctx(['/alice/skills']))).toEqual(NO_CHANGE);
  });

  it('removes stale and pre-0.16 entries too', () => {
    const context: SkillsContext = {
      folders,
      config: {
        load: {
          extraDirs: [staleGeneral, legacySkills, ownLegacySelfHosted],
          otherKey: 'kept',
        },
      },
    };
    expect(uninstallChange(context)).toEqual({
      sets: [],
      unsets: ['skills.load.extraDirs'],
    });
  });
});

describe('statusLines', () => {
  it('reports mode, wiring, provided skills, stale and shadowing', () => {
    const context = ctx([staleGeneral, folders.openclaw, folders.selfHosted]);
    const lines = statusLines(context, {
      mode: 'selfHosted',
      providedSkills: {
        general: ['jeeves-coding', 'jeeves-platform'],
        openclaw: ['jeeves-cli'],
        selfHosted: ['jeeves-onboarding'],
      },
      shadows: {
        'jeeves-onboarding': [
          'workspace skills/',
          'managed skills (/state/skills)',
        ],
      },
    });

    expect(lines).toEqual([
      'mode: self-hosted',
      `skills/general/: ${folders.general} — stale (wired as ${staleGeneral})`,
      '  jeeves-coding',
      '  jeeves-platform',
      `skills/openclaw/: ${folders.openclaw} — wired`,
      '  jeeves-cli',
      `skills/self-hosted/: ${folders.selfHosted} — wired`,
      '  jeeves-onboarding (also in: workspace skills/; managed skills (/state/skills))',
    ]);
  });

  it('reports a pre-0.16 entry as stale for each folder it stands for', () => {
    const lines = statusLines(ctx([legacySkills]), {
      mode: 'managed',
      providedSkills: { general: [], openclaw: [], selfHosted: [] },
      shadows: {},
    });
    expect(lines).toEqual([
      'mode: managed',
      `skills/general/: ${folders.general} — stale (wired as ${legacySkills})`,
      `skills/openclaw/: ${folders.openclaw} — stale (wired as ${legacySkills})`,
      `skills/self-hosted/: ${folders.selfHosted} — missing`,
    ]);
  });

  it('reports missing when nothing is wired', () => {
    const lines = statusLines(ctx(), {
      mode: 'selfHosted',
      providedSkills: { general: [], openclaw: [], selfHosted: [] },
      shadows: {},
    });
    expect(lines.slice(1)).toEqual([
      `skills/general/: ${folders.general} — missing`,
      `skills/openclaw/: ${folders.openclaw} — missing`,
      `skills/self-hosted/: ${folders.selfHosted} — missing`,
    ]);
  });
});
