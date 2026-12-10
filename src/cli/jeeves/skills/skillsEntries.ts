/**
 * Classification of `skills.load.extraDirs` entries for `jeeves skills`
 * (Decision 71): which entries are this package's folders (the running
 * package's, a stale copy from another install location, or a pre-0.16
 * `skills/` or `skills-self-hosted/` entry), and which folders each stands
 * for. Pure; no I/O.
 *
 * @module
 */

import { SKILL_GROUP_DIRS, type SkillsFolders } from './skillsFolders.js';

/** One of this package's three skill folders. */
export type FolderKey = keyof SkillsFolders;

/** Every folder, in wiring and report order. */
export const FOLDER_KEYS: readonly FolderKey[] = [
  'general',
  'openclaw',
  'selfHosted',
];

/** The installed package's location, as it ends every entry of ours. */
const PACKAGE_SUFFIX = '/node_modules/@karmaniverous/jeeves';

/**
 * Path suffix identifying each folder in any install location, so a
 * stale copy (e.g. after an nvm/Node change) is still recognised.
 */
const FOLDER_SUFFIX: Readonly<Record<FolderKey, string>> = {
  general: `${PACKAGE_SUFFIX}/${SKILL_GROUP_DIRS.general}`,
  openclaw: `${PACKAGE_SUFFIX}/${SKILL_GROUP_DIRS.openclaw}`,
  selfHosted: `${PACKAGE_SUFFIX}/${SKILL_GROUP_DIRS.selfHosted}`,
};

/**
 * The pre-0.16 folders (the running package's own, or any install
 * location's), and the folders that replace each: `skills/` held every instance's skills; `skills-self-hosted/` the
 * self-hosted one.
 */
const LEGACY_FOLDERS: readonly {
  dir: string;
  replacedBy: readonly FolderKey[];
}[] = [
  { dir: 'skills', replacedBy: ['general', 'openclaw'] },
  { dir: 'skills-self-hosted', replacedBy: ['selfHosted'] },
];

/** Normalize a path for comparison: forward slashes, no trailing slash. */
const normalize = (value: string): string =>
  value.replace(/\\/g, '/').replace(/\/+$/, '');

/** Whether two paths are the same after {@link normalize}. */
export const samePath = (a: string, b: string): boolean =>
  normalize(a) === normalize(b);

/** How an `extraDirs` entry relates to this package's folders. */
type EntryKind =
  /** One folder: the running package's, or an old install's copy. */
  | { kind: 'folder'; folder: FolderKey }
  /** A pre-0.16 folder, standing for the folders that replace it. */
  | { kind: 'legacy'; replacedBy: readonly FolderKey[] };

/**
 * Classify an `extraDirs` entry as one of this package's folders (current,
 * stale or pre-0.16), or `undefined` for anyone else's entry.
 */
function entryKind(
  entry: string,
  folders: SkillsFolders,
): EntryKind | undefined {
  for (const folder of FOLDER_KEYS) {
    if (
      samePath(entry, folders[folder]) ||
      normalize(entry).endsWith(FOLDER_SUFFIX[folder])
    )
      return { kind: 'folder', folder };
  }
  // The running package's root: `general` is `<root>/skills/general`.
  const root = normalize(folders.general).slice(
    0,
    -`/${SKILL_GROUP_DIRS.general}`.length,
  );
  const legacy = LEGACY_FOLDERS.find(
    (l) =>
      samePath(entry, `${root}/${l.dir}`) ||
      normalize(entry).endsWith(`${PACKAGE_SUFFIX}/${l.dir}`),
  );
  return legacy ? { kind: 'legacy', replacedBy: legacy.replacedBy } : undefined;
}

/**
 * The folders an entry stands for: its own folder, the folders a pre-0.16
 * entry is replaced by, or none for anyone else's entry.
 *
 * @param entry - An `extraDirs` entry.
 * @param folders - This package's folders.
 * @returns The folders, in order.
 */
export const foldersOf = (
  entry: string,
  folders: SkillsFolders,
): FolderKey[] => {
  const kind = entryKind(entry, folders);
  if (!kind) return [];
  return kind.kind === 'folder' ? [kind.folder] : [...kind.replacedBy];
};

/**
 * Whether an `extraDirs` entry is one of this package's folders (any
 * folder, current, stale or pre-0.16).
 *
 * @param entry - An `extraDirs` entry.
 * @param folders - This package's folders.
 * @returns `true` for this package's entries.
 */
export const isOwnEntry = (entry: string, folders: SkillsFolders): boolean =>
  entryKind(entry, folders) !== undefined;
