/**
 * Guards for each skill `@karmaniverous/jeeves` ships (spec Decisions 68
 * and 71): every shipped `SKILL.md` carries valid frontmatter whose `name`
 * matches its folder, stays thin, links (from it and its reference files)
 * only to files it ships, and is in the npm package. Every-instance skills
 * (`skills/general/`, `skills/openclaw/`) carry no managed-fleet
 * specifics, which belong to jeeves-tools' `jeeves-platform-managed`; a
 * `skills/general/` skill also names no host-only operation, since the
 * Claude plugin ships that folder as is. The layout itself is guarded in
 * `shippedSkills.layout.test.ts`.
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';

import { describe, expect, it } from 'vitest';

import { validateSkillFrontmatter } from '../plugin/skillFrontmatter.js';
import { getErrorMessage } from '../utils.js';
import {
  EVERY_INSTANCE,
  FLEET_PATTERNS,
  GENERAL,
  HOST_ONLY_PATTERNS,
  MAX_DESCRIPTION_CHARS,
  MAX_SKILL_CHARS,
  read,
  referenceFiles,
  relativeLinks,
  root,
  SELF_HOSTED,
  SELF_HOSTED_FORBIDDEN_PATTERNS,
  SKILL_FOLDERS,
  skillDirs,
  skillTexts,
} from './shippedSkillsTestKit.js';

/**
 * Run a check on every skill in the given folders, then fail once, naming
 * each skill that failed and why.
 */
function checkEachSkill(
  folders: readonly string[],
  check: (folder: string, name: string) => void,
): void {
  const failures: string[] = [];
  for (const folder of folders)
    for (const name of skillDirs(folder))
      try {
        check(folder, name);
      } catch (error) {
        failures.push(`${folder}/${name}: ${getErrorMessage(error)}`);
      }
  expect(failures).toEqual([]);
}

describe('shipped skills', () => {
  it('includes every shipped skill and its linked files in the npm package', () => {
    const packArgs = ['pack', '--dry-run', '--json', '--ignore-scripts'];
    // Windows runs npm's .cmd shim through cmd.exe explicitly: `shell: true`
    // with an args array is deprecated (DEP0190).
    const [command, args] =
      process.platform === 'win32'
        ? ['cmd.exe', ['/d', '/s', '/c', 'npm', ...packArgs]]
        : ['npm', packArgs];
    const [pack] = JSON.parse(
      execFileSync(command, args, { cwd: root, encoding: 'utf8' }),
    ) as [{ files: { path: string }[] }];
    const files = pack.files.map((file) => file.path);
    for (const folder of SKILL_FOLDERS)
      for (const name of skillDirs(folder))
        for (const target of ['SKILL.md', ...relativeLinks(read(folder, name))])
          expect(files).toContain(posix.join(folder, name, target));
  }, 60_000);

  it('have valid frontmatter naming their folder', () => {
    checkEachSkill(SKILL_FOLDERS, (folder, name) => {
      expect(validateSkillFrontmatter(read(folder, name)).name).toBe(
        posix.basename(name),
      );
    });
  });

  it('are named jeeves-* (every skill this package ships)', () => {
    checkEachSkill(SKILL_FOLDERS, (folder, name) => {
      expect(validateSkillFrontmatter(read(folder, name)).name).toMatch(
        /^jeeves-/,
      );
    });
  });

  it(`keep their descriptions within ${String(MAX_DESCRIPTION_CHARS)} characters`, () => {
    checkEachSkill(SKILL_FOLDERS, (folder, name) => {
      expect(
        validateSkillFrontmatter(read(folder, name)).description.length,
      ).toBeLessThanOrEqual(MAX_DESCRIPTION_CHARS);
    });
  });

  it('stay thin', () => {
    checkEachSkill(SKILL_FOLDERS, (folder, name) => {
      expect(read(folder, name).length).toBeLessThanOrEqual(MAX_SKILL_CHARS);
    });
  });

  it('link only to files they ship', () => {
    checkEachSkill(SKILL_FOLDERS, (folder, name) => {
      const broken = relativeLinks(read(folder, name)).filter(
        (target) => !existsSync(join(root, folder, name, target)),
      );
      expect(broken).toEqual([]);
    });
  });

  it('link from their reference files only to files they ship', () => {
    checkEachSkill(SKILL_FOLDERS, (folder, name) => {
      const refs = join(root, folder, name, 'references');
      // A `{placeholder}` link is template text for the spec author.
      for (const file of referenceFiles(folder, name))
        for (const target of relativeLinks(
          readFileSync(join(refs, file), 'utf8'),
        ).filter((link) => !/\{[a-z][a-z-]*\}/.test(link)))
          expect(existsSync(join(refs, target)), `${file} → ${target}`).toBe(
            true,
          );
    });
  });

  it('name no host-only operation in general/, references included', () => {
    checkEachSkill([GENERAL], (folder, name) => {
      for (const text of skillTexts(folder, name))
        for (const pattern of HOST_ONLY_PATTERNS)
          expect(text).not.toMatch(pattern);
    });
  });

  it('carry no managed-fleet specifics on every instance, references included', () => {
    checkEachSkill(EVERY_INSTANCE, (folder, name) => {
      for (const text of skillTexts(folder, name))
        for (const pattern of FLEET_PATTERNS) expect(text).not.toMatch(pattern);
    });
  });

  it('link every reference file from their SKILL.md on every instance', () => {
    checkEachSkill(EVERY_INSTANCE, (folder, name) => {
      const linked = relativeLinks(read(folder, name));
      for (const file of referenceFiles(folder, name))
        expect(linked).toContain(`references/${file}`);
    });
  });

  it('keeps jeeves-onboarding free of managed/operator content', () => {
    const skill = read(SELF_HOSTED, 'jeeves-onboarding');
    const template = readFileSync(
      join(
        root,
        SELF_HOSTED,
        'jeeves-onboarding',
        'references',
        'onboarding-checklist.md',
      ),
      'utf8',
    );
    for (const pattern of SELF_HOSTED_FORBIDDEN_PATTERNS) {
      expect(skill).not.toMatch(pattern);
      expect(template).not.toMatch(pattern);
    }
  });
});
