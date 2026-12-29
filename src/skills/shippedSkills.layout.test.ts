/**
 * Layout guards for the skills `@karmaniverous/jeeves` ships (Decision 71,
 * regrouped 0.16): `skills/` holds exactly `general/`, `openclaw/` and
 * `self-hosted/`; each group carries its skills; no skill sits deeper than
 * OpenClaw searches a wired folder; and the pattern and link helpers the
 * per-skill guards use catch what they should.
 */

import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  FLEET_PATTERNS,
  GENERAL,
  HOST_ONLY_PATTERNS,
  OPENCLAW,
  relativeLinks,
  root,
  SKILL_FOLDERS,
  skillDirs,
  skillPathsUnder,
  tooDeepSkillDirs,
} from './shippedSkillsTestKit.js';

describe('shipped skills layout', () => {
  it('groups skills/ into general/, openclaw/ and self-hosted/ only', () => {
    expect(
      readdirSync(join(root, 'skills'), { withFileTypes: true })
        .map((e) => e.name)
        .sort(),
    ).toEqual(['general', 'openclaw', 'self-hosted']);
  });

  it("keeps every skill within OpenClaw's reach of its wired folder", () => {
    for (const folder of SKILL_FOLDERS)
      expect(tooDeepSkillDirs(join(root, folder))).toEqual([]);
  });

  it('lists flat and grouped skills, so every per-skill guard sees them', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'jeeves-skill-list-'));
    try {
      const put = (...parts: string[]) => {
        mkdirSync(join(tmp, ...parts), { recursive: true });
        writeFileSync(join(tmp, ...parts, 'SKILL.md'), '# x\n');
      };
      put('flat');
      put('group', 'grouped');
      mkdirSync(join(tmp, 'empty'));
      expect(skillPathsUnder(tmp)).toEqual(['flat', 'group/grouped']);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('flags a skill below more than one grouping folder', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'jeeves-skill-depth-'));
    try {
      const put = (...parts: string[]) => {
        mkdirSync(join(tmp, ...parts), { recursive: true });
        writeFileSync(join(tmp, ...parts, 'SKILL.md'), '# x\n');
      };
      put('flat');
      put('group', 'grouped');
      put('group', 'sub', 'too-deep');
      expect(tooDeepSkillDirs(tmp)).toEqual(['group/sub']);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('ships the general skills', () => {
    expect(skillDirs(GENERAL)).toEqual(
      expect.arrayContaining([
        'jeeves-aws-ssm',
        'jeeves-coding',
        'jeeves-platform',
        'jeeves-pull-requests',
        'jeeves-specs',
      ]),
    );
  });

  it('ships the OpenClaw host skills', () => {
    expect(skillDirs(OPENCLAW)).toEqual(
      expect.arrayContaining([
        'jeeves-cli',
        'jeeves-session-model-verification',
        'jeeves-session-status-peek',
      ]),
    );
  });

  it('catches host-only operations', () => {
    const caught = (text: string) =>
      HOST_ONLY_PATTERNS.some((p) => p.test(text));
    expect(caught('run `jeeves skills install`')).toBe(true);
    expect(caught('openclaw config get skills.limits')).toBe(true);
    expect(caught('`jeeves config core.workspace`')).toBe(true);
    expect(caught('trim MEMORY.md under its budget')).toBe(true);
    expect(caught('HEARTBEAT.md is never read')).toBe(true);
    expect(caught('agents.defaults.bootstrapMaxChars')).toBe(true);
    expect(caught('edit openclaw.json')).toBe(true);
    // Naming what core writes is true anywhere: allowed.
    expect(caught('core writes the SOUL.md and AGENTS.md managed blocks')).toBe(
      false,
    );
    expect(caught('the jeeves CLI writes managed blocks')).toBe(false);
  });

  it('catches managed-fleet paths such as /opt/dev', () => {
    const caught = (text: string) => FLEET_PATTERNS.some((p) => p.test(text));
    expect(caught('clone into /opt/dev/org/repo')).toBe(true);
    expect(caught('/opt/jeeves/config')).toBe(true);
    expect(caught('a designated dev repos directory')).toBe(false);
  });

  it('finds only relative link targets', () => {
    expect(
      relativeLinks(
        '[a](references/a.md) [b](https://x.y) [c](#top) [d](mailto:x@y) ' +
          '[e](./references/e.md#3-fix-rules) [f](<references/f.md> "F") ' +
          "[g](references/g.md 'G') [h](references/h.md (H)) " +
          '[i](<references/i i.md>) [j](../other/SKILL.md)',
      ),
    ).toEqual([
      'references/a.md',
      'references/e.md',
      'references/f.md',
      'references/g.md',
      'references/h.md',
      'references/i i.md',
      '../other/SKILL.md',
    ]);
  });
});
