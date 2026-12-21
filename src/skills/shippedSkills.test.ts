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
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';

import { describe, expect, it } from 'vitest';

import { validateSkillFrontmatter } from '../plugin/skillFrontmatter.js';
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

describe('shipped skills', () => {
  it('points jeeves-coding at jeeves-pull-requests', () => {
    expect(read(GENERAL, 'jeeves-coding')).toContain('`jeeves-pull-requests`');
  });

  it('keeps the shared-CI rule in jeeves-coding: CI is the framework, repos give the scripts', () => {
    const coding = read(GENERAL, 'jeeves-coding');
    expect(coding).toContain('## Shared CI Workflows');
    expect(coding).toContain(
      'CI provides the framework; each repo provides the scripts.',
    );
    expect(coding).toMatch(
      /Never give a job a default command, `npm run <script> --if-present`/,
    );
  });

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

  for (const folder of SKILL_FOLDERS) {
    for (const name of skillDirs(folder)) {
      describe(`${folder}/${name}`, () => {
        const content = read(folder, name);

        it('has valid frontmatter naming its folder', () => {
          expect(validateSkillFrontmatter(content).name).toBe(
            posix.basename(name),
          );
        });

        it('is named jeeves-* (every skill this package ships)', () => {
          expect(validateSkillFrontmatter(content).name).toMatch(/^jeeves-/);
        });

        it(`keeps its description within ${String(MAX_DESCRIPTION_CHARS)} characters`, () => {
          expect(
            validateSkillFrontmatter(content).description.length,
          ).toBeLessThanOrEqual(MAX_DESCRIPTION_CHARS);
        });

        it('stays thin', () => {
          expect(content.length).toBeLessThanOrEqual(MAX_SKILL_CHARS);
        });

        it('links only to files it ships', () => {
          for (const target of relativeLinks(content))
            expect(existsSync(join(root, folder, name, target))).toBe(true);
        });

        it('links from its reference files only to files it ships', () => {
          const refs = join(root, folder, name, 'references');
          // A `{placeholder}` link is template text for the spec author.
          for (const file of referenceFiles(folder, name))
            for (const target of relativeLinks(
              readFileSync(join(refs, file), 'utf8'),
            ).filter((link) => !/\{[a-z][a-z-]*\}/.test(link)))
              expect(
                existsSync(join(refs, target)),
                `${file} → ${target}`,
              ).toBe(true);
        });

        if (folder === GENERAL) {
          it('names no host-only operation, references included', () => {
            for (const text of skillTexts(folder, name))
              for (const pattern of HOST_ONLY_PATTERNS)
                expect(text).not.toMatch(pattern);
          });
        }

        if (EVERY_INSTANCE.includes(folder)) {
          it('carries no managed-fleet specifics, references included', () => {
            for (const text of skillTexts(folder, name))
              for (const pattern of FLEET_PATTERNS)
                expect(text).not.toMatch(pattern);
          });

          it('links every reference file from its SKILL.md', () => {
            const linked = relativeLinks(content);
            for (const file of referenceFiles(folder, name))
              expect(linked).toContain(`references/${file}`);
          });
        }
      });
    }
  }

  it('ships the jeeves-specs references', () => {
    const refs = join(root, GENERAL, 'jeeves-specs', 'references');
    expect(readdirSync(refs).sort()).toEqual([
      'decision-log.md',
      'plan-execution.md',
      'release-reconciliation.md',
      'reviews.md',
      'spec-index.md',
      'spec-to-code-guide.md',
      'spec.md',
      'version.md',
    ]);
  });

  it('keeps the explicit single-threaded-or-parallel call in jeeves-specs', () => {
    const refs = join(root, GENERAL, 'jeeves-specs', 'references');
    const guide = readFileSync(join(refs, 'spec-to-code-guide.md'), 'utf8');
    // Sharing a tree, or not knowing, must mean one row at a time.
    expect(guide).toMatch(
      /\*\*Single-threaded\*\* when the threads would share a working tree/,
    );
    expect(guide).toContain("Also single-threaded when you can't tell.");
    expect(guide).toContain('**Parallel** only when you can confirm');
    expect(guide).toContain(
      'A dev plan with no Waves block runs one row at a time',
    );
    const reviews = readFileSync(join(refs, 'reviews.md'), 'utf8');
    expect(reviews).toContain('**Are its waves parallel-safe?**');
    for (const template of ['version.md', 'spec.md'])
      expect(readFileSync(join(refs, template), 'utf8')).toMatch(
        /Waves\n\n> ✏️ \*\*Open\.\*\*[\s\S]*\| Wave \| Row \| Footprint /,
      );
  });

  it('ships the self-hosted jeeves-onboarding skill', () => {
    expect(skillDirs(SELF_HOSTED)).toEqual(
      expect.arrayContaining(['jeeves-onboarding']),
    );
  });

  it('ships the jeeves-onboarding checklist template', () => {
    const refs = join(root, SELF_HOSTED, 'jeeves-onboarding', 'references');
    expect(readdirSync(refs)).toContain('onboarding-checklist.md');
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
