/**
 * Shared constants and file helpers for the shipped-skills guards
 * (`shippedSkills.test.ts`, `shippedSkills.layout.test.ts`). Test support
 * only: reads this package's `skills/` folders; no writes.
 *
 * @module
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, posix, relative, sep } from 'node:path';

import { getPackageRoot } from '../plugin/index.js';

const packageRoot = getPackageRoot(import.meta.url);
if (packageRoot === undefined) throw new Error('package root not found');
export const root: string = packageRoot;

/** Upper bound on a SKILL.md body, in characters. */
export const MAX_SKILL_CHARS = 20_000;

/**
 * Upper bound on a skill description, in characters. OpenClaw cuts every
 * description in the catalog to a compact form once the full catalog exceeds
 * `skills.limits.maxSkillsPromptChars`, so shipped descriptions stay short.
 */
export const MAX_DESCRIPTION_CHARS = 160;

/** Managed-fleet detail that must not appear in a generic skill. */
export const FLEET_PATTERNS = [
  /\/opt\//,
  /jeeves-tools (config set|deploy)/,
  /systemd unit/i,
];

/**
 * Host-only operations a `general/` skill must not name: they would be wrong
 * outside an OpenClaw host (the Claude plugin ships `general/` as is). The
 * workspace bootstrap files are caught where only a host operates on them
 * (`MEMORY.md`, `HEARTBEAT.md`, `TOOLS.md`, `bootstrapMaxChars`); naming
 * the SOUL.md and AGENTS.md blocks core writes is true anywhere, so allowed.
 */
export const HOST_ONLY_PATTERNS = [
  /\bjeeves (install|update|uninstall|skills|status|patch-openclaw|config)\b/,
  /\bopenclaw (config|plugins|gateway|skills|cron)\b/,
  /openclaw\.json/,
  /skills\.load/,
  /extraDirs/,
  /GH_CONFIG_DIR/,
  /sessions_spawn/,
  /\b(MEMORY|HEARTBEAT|TOOLS)\.md\b/,
  /bootstrapMaxChars/,
];

/** The skill groups under `skills/`, by where a skill can run. */
export const GENERAL = 'skills/general';
export const OPENCLAW = 'skills/openclaw';
export const SELF_HOSTED = 'skills/self-hosted';

/** Every folder that holds shipped skills. */
export const SKILL_FOLDERS = [GENERAL, OPENCLAW, SELF_HOSTED];

/** Folders whose skills every instance gets (managed and self-hosted). */
export const EVERY_INSTANCE = [GENERAL, OPENCLAW];

/** Managed-fleet / operator-driven detail forbidden in the self-hosted onboarding skill. */
export const SELF_HOSTED_FORBIDDEN_PATTERNS = [
  /\/opt\/jeeves/,
  /jeeves-tools config set/,
  /jeeves-tools deploy/,
  /operator/,
];

/**
 * Every skill folder under `dir` that OpenClaw loads when `dir` is wired
 * (not named `skills`): `<skill>/` or `<group>/<skill>/`, as `/`-separated
 * paths relative to `dir`. Matches the reach {@link tooDeepSkillDirs}
 * guards, so a grouped skill still gets every per-skill check.
 *
 * @param dir - A wired skill folder.
 * @returns Relative skill paths, sorted.
 */
export function skillPathsUnder(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const found: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    if (existsSync(join(dir, e.name, 'SKILL.md'))) found.push(e.name);
    else
      for (const g of readdirSync(join(dir, e.name), { withFileTypes: true }))
        if (
          g.isDirectory() &&
          existsSync(join(dir, e.name, g.name, 'SKILL.md'))
        )
          found.push(`${e.name}/${g.name}`);
  }
  return found.sort();
}

/** Skill paths under one of this package's folders (see {@link skillPathsUnder}). */
export const skillDirs = (folder: string): string[] =>
  skillPathsUnder(join(root, folder));

export const read = (folder: string, name: string): string =>
  readFileSync(join(root, folder, name, 'SKILL.md'), 'utf8');

/**
 * Relative Markdown link targets in `content`, normalised and without their
 * `#fragment` (URLs, `mailto:` and same-page anchors excluded). Accepts
 * `<target>` (spaces allowed) and a `"title"`, `'title'` or `(title)`.
 */
export const relativeLinks = (content: string): string[] =>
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
export const referenceFiles = (folder: string, name: string): string[] => {
  const dir = join(root, folder, name, 'references');
  return existsSync(dir) ? readdirSync(dir).sort() : [];
};

/** A skill's `SKILL.md` followed by each of its reference files' content. */
export const skillTexts = (folder: string, name: string): string[] => [
  read(folder, name),
  ...referenceFiles(folder, name).map((file) =>
    readFileSync(join(root, folder, name, 'references', file), 'utf8'),
  ),
];

/**
 * Directories under `folder` that hold no `SKILL.md` yet sit deeper than
 * OpenClaw searches a wired folder not named `skills` (2 levels, OpenClaw
 * 2026.9.6 skill-root-discovery): a skill below one would never load.
 *
 * @param folder - A wired skill folder.
 * @returns Offending directories, relative to `folder`.
 */
export function tooDeepSkillDirs(folder: string): string[] {
  const tooDeep: string[] = [];
  const walk = (dir: string, depth: number): void => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (!e.isDirectory()) continue;
      const child = join(dir, e.name);
      if (existsSync(join(child, 'SKILL.md'))) continue;
      if (depth >= 2)
        tooDeep.push(relative(folder, child).split(sep).join(posix.sep));
      else walk(child, depth + 1);
    }
  };
  walk(folder, 1);
  return tooDeep;
}
