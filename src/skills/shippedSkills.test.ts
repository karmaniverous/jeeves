/**
 * Guards for the skills `@karmaniverous/jeeves` ships (spec Decisions 68
 * and 71): every shipped `SKILL.md` carries valid frontmatter whose `name`
 * matches its folder, stays thin, links only to files it ships, and (in the
 * every-instance `skills/` groups) carries no managed-fleet specifics, which
 * belong to jeeves-tools' `jeeves-platform-managed`.
 *
 * `skills/` holds two groups, by where a skill can run: `general/` (only a
 * shell, git and GitHub: OpenClaw hosts and the Claude plugin, which copies
 * the folder at build) and `openclaw/` (an OpenClaw host). A `general/` skill
 * names no host-only operation.
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';

import { describe, expect, it } from 'vitest';

import { getPackageRoot } from '../plugin/index.js';
import { validateSkillFrontmatter } from '../plugin/skillFrontmatter.js';

const packageRoot = getPackageRoot(import.meta.url);
if (packageRoot === undefined) throw new Error('package root not found');
const root: string = packageRoot;

/** Upper bound on a SKILL.md body, in characters. */
const MAX_SKILL_CHARS = 20_000;

/**
 * Upper bound on a skill description, in characters. OpenClaw cuts every
 * description in the catalog to a compact form once the full catalog exceeds
 * `skills.limits.maxSkillsPromptChars`, so shipped descriptions stay short.
 */
const MAX_DESCRIPTION_CHARS = 160;

/** Managed-fleet detail that must not appear in a generic skill. */
const FLEET_PATTERNS = [
  /\/opt\//,
  /jeeves-tools (config set|deploy)/,
  /systemd unit/i,
];

/**
 * Host-only operations a `general/` skill must not name: they would be wrong
 * outside an OpenClaw host (the Claude plugin ships `general/` as is).
 */
const HOST_ONLY_PATTERNS = [
  /\bjeeves (install|update|uninstall|skills|status|patch-openclaw)\b/,
  /\bopenclaw (config|plugins|gateway|skills|cron)\b/,
  /skills\.load/,
  /extraDirs/,
  /GH_CONFIG_DIR/,
  /sessions_spawn/,
];

/** The skill groups under `skills/`, by where a skill can run. */
const GENERAL = 'skills/general';
const OPENCLAW = 'skills/openclaw';

/** Every folder that holds shipped skills directly. */
const SELF_HOSTED = 'skills/self-hosted';
const SKILL_FOLDERS = [GENERAL, OPENCLAW, SELF_HOSTED];

/** Folders whose skills every instance gets (managed and self-hosted). */
const EVERY_INSTANCE = [GENERAL, OPENCLAW];

/** Managed-fleet / operator-driven detail forbidden in the self-hosted onboarding skill. */
const SELF_HOSTED_FORBIDDEN_PATTERNS = [
  /\/opt\/jeeves/,
  /jeeves-tools config set/,
  /jeeves-tools deploy/,
  /operator/,
];

const skillDirs = (folder: string): string[] => {
  const dir = join(root, folder);
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(join(dir, e.name, 'SKILL.md')))
    .map((e) => e.name)
    .sort();
};

const read = (folder: string, name: string): string =>
  readFileSync(join(root, folder, name, 'SKILL.md'), 'utf8');

/**
 * Relative Markdown link targets in `content`, normalised and without their
 * `#fragment` (URLs, `mailto:` and same-page anchors excluded). Accepts
 * `<target>` (spaces allowed) and a `"title"`, `'title'` or `(title)`.
 */
const relativeLinks = (content: string): string[] =>
  [
    ...content.matchAll(
      /\]\(\s*(?:<([^>]+)>|([^)\s]+))(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*\)/g,
    ),
  ]
    // Exactly one group matched; join() renders the other (undefined) as ''.
    .map((match) => [match[1], match[2]].join(''))
    .filter((target) => !/^([a-z][a-z0-9+.-]*:|#)/i.test(target))
    .map((target) => posix.normalize(target.replace(/#.*$/, '')));

/** Files in a skill's `references/` folder (none when it has no folder). */
const referenceFiles = (folder: string, name: string): string[] => {
  const dir = join(root, folder, name, 'references');
  return existsSync(dir) ? readdirSync(dir).sort() : [];
};

/** A skill's `SKILL.md` followed by each of its reference files' content. */
const skillTexts = (folder: string, name: string): string[] => [
  read(folder, name),
  ...referenceFiles(folder, name).map((file) =>
    readFileSync(join(root, folder, name, 'references', file), 'utf8'),
  ),
];

describe('shipped skills', () => {
  it('groups skills/ into general/, openclaw/ and self-hosted/ only', () => {
    expect(
      readdirSync(join(root, 'skills'), { withFileTypes: true })
        .map((e) => e.name)
        .sort(),
    ).toEqual(['general', 'openclaw', 'self-hosted']);
  });

  it("keeps every skill within OpenClaw's reach of its wired folder", () => {
    // A wired folder not named `skills` is searched only 2 levels deep
    // (OpenClaw 2026.9.6 skill-root-discovery), so a SKILL.md deeper than
    // `<folder>/<group>/<skill>/SKILL.md` would silently never load.
    const tooDeep: string[] = [];
    const walk = (dir: string, depth: number): void => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        if (!e.isDirectory()) continue;
        const child = join(dir, e.name);
        if (existsSync(join(child, 'SKILL.md'))) continue;
        if (depth >= 2) tooDeep.push(posix.relative(root, child));
        else walk(child, depth + 1);
      }
    };
    for (const folder of SKILL_FOLDERS) walk(join(root, folder), 1);
    expect(tooDeep).toEqual([]);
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
    expect(skillDirs(OPENCLAW)).toEqual(expect.arrayContaining(['jeeves-cli']));
  });

  it('catches host-only operations', () => {
    const caught = (text: string) =>
      HOST_ONLY_PATTERNS.some((p) => p.test(text));
    expect(caught('run `jeeves skills install`')).toBe(true);
    expect(caught('openclaw config get skills.limits')).toBe(true);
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

  it('points jeeves-coding at jeeves-pull-requests', () => {
    expect(read(GENERAL, 'jeeves-coding')).toContain('`jeeves-pull-requests`');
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
          expect(validateSkillFrontmatter(content).name).toBe(name);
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
      'spec-index.md',
      'spec-to-code-guide.md',
      'spec.md',
      'version.md',
    ]);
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
