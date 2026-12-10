/**
 * Filesystem resolution for this package's three shipped skill folders
 * (Decision 71, regrouped by where a skill can run): `skills/general/`
 * (needs only a shell, git and GitHub: every instance, and the Claude
 * plugin), `skills/openclaw/` (needs an OpenClaw host: every instance) and
 * `skills/self-hosted/` (non-managed instances only), and the one skill
 * discovery used for them and for every other skill source.
 *
 * @remarks
 * Discovery mirrors OpenClaw's grouped layout: a skill is any directory
 * holding a `SKILL.md`, with traversal stopping at the first `SKILL.md`.
 * OpenClaw looks up to 6 levels below a root, except that a
 * `skills.load.extraDirs` root not named `skills` is searched only 2 levels
 * deep, and a `skills/` folder directly under any root is searched 6 levels
 * below itself (`skill-root-discovery`, OpenClaw 2026.9.6), so discovery
 * here does the same. A skill's name is the frontmatter `name`, or the
 * directory name when the frontmatter is missing or invalid.
 *
 * @module
 */

import fs from 'node:fs';
import path from 'node:path';

import { validateSkillFrontmatter } from '../../../plugin/skillFrontmatter.js';

/** The package folder that holds the skill groups. */
export const SKILLS_DIR = 'skills';

/** Each skill group's folder, relative to the package root. */
export const SKILL_GROUP_DIRS = {
  general: 'skills/general',
  openclaw: 'skills/openclaw',
  selfHosted: 'skills/self-hosted',
} as const;

/** Absolute paths of this package's three skill folders. */
export type SkillsFolders = Record<keyof typeof SKILL_GROUP_DIRS, string>;

/**
 * Resolve this package's three skill folders from its root.
 *
 * @param packageRoot - Absolute path to this package's root (from
 *   `getPackageRoot(import.meta.url)`).
 * @returns The three folder paths.
 */
export function resolveSkillsFolders(packageRoot: string): SkillsFolders {
  return {
    general: path.join(packageRoot, SKILL_GROUP_DIRS.general),
    openclaw: path.join(packageRoot, SKILL_GROUP_DIRS.openclaw),
    selfHosted: path.join(packageRoot, SKILL_GROUP_DIRS.selfHosted),
  };
}

/** How deep below a root named `skills` OpenClaw looks for `SKILL.md`. */
const MAX_DEPTH_SKILLS_ROOT = 6;

/** How deep below any other configured root OpenClaw looks for `SKILL.md`. */
const MAX_DEPTH_OTHER_ROOT = 2;

/**
 * How deep OpenClaw looks for `SKILL.md` below an `extraDirs` root: 6 levels
 * when the root is named `skills`, else 2. (Every other source, such as the
 * workspace, managed, Workshop and plugin skills, is searched 6 deep.)
 *
 * @param root - An `extraDirs` root.
 * @returns The deepest level searched (1 = the root's own children).
 */
export const maxSkillDepth = (root: string): number =>
  path.basename(path.resolve(root)) === SKILLS_DIR
    ? MAX_DEPTH_SKILLS_ROOT
    : MAX_DEPTH_OTHER_ROOT;

/**
 * A directory's entries, or none when it cannot be read.
 *
 * @param dir - Directory to read.
 * @returns Its entries (empty on any error).
 */
export function readEntries(dir: string): fs.Dirent[] {
  try {
    return fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
}

/** The skill name a `SKILL.md` declares, falling back to its folder name. */
function skillName(skillDir: string): string {
  try {
    const content = fs.readFileSync(path.join(skillDir, 'SKILL.md'), 'utf8');
    return validateSkillFrontmatter(content).name;
  } catch {
    return path.basename(skillDir);
  }
}

/**
 * Whether an entry is a directory, following symlinks and junctions
 * (OpenClaw's `plugin-skills/` index is made of them).
 */
function isDirectoryEntry(entry: fs.Dirent, fullPath: string): boolean {
  if (entry.isDirectory()) return true;
  if (!entry.isSymbolicLink()) return false;
  try {
    return fs.statSync(fullPath).isDirectory();
  } catch {
    return false;
  }
}

/**
 * Every skill name under a root, discovered as OpenClaw does.
 *
 * @param root - Skill root to scan.
 * @param extraDir - `true` when the root is a `skills.load.extraDirs`
 *   entry, which OpenClaw searches only to {@link maxSkillDepth}; any other
 *   source is searched 6 levels deep. Either way, a `skills/` folder
 *   directly under the root is searched 6 levels below itself (OpenClaw
 *   2026.9.6 queues it at depth 0 for every source).
 * @returns Skill names, sorted and de-duplicated.
 */
export function discoverSkillNames(root: string, extraDir = false): string[] {
  const names = new Set<string>();
  const walk = (dir: string, depth: number, maxDepth: number): void => {
    for (const entry of readEntries(dir)) {
      const child = path.join(dir, entry.name);
      if (!isDirectoryEntry(entry, child)) continue;
      if (fs.existsSync(path.join(child, 'SKILL.md'))) {
        names.add(skillName(child));
      } else if (dir === root && entry.name === SKILLS_DIR) {
        walk(child, 1, MAX_DEPTH_SKILLS_ROOT);
      } else if (depth < maxDepth) {
        walk(child, depth + 1, maxDepth);
      }
    }
  };
  walk(root, 1, extraDir ? maxSkillDepth(root) : MAX_DEPTH_SKILLS_ROOT);
  return [...names].sort();
}
