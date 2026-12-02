/**
 * Locating things on disk for `composeContent`: the evaluating package
 * (`from`), an installed package's folder (walking `node_modules`, never
 * through `exports`), and a part's path inside a package (the name-or-path
 * rule and containment). Reads only `package.json` files and directories.
 *
 * @module
 */

import { existsSync, readFileSync } from 'node:fs';
import {
  dirname,
  isAbsolute,
  join,
  posix,
  relative,
  resolve,
  sep,
  win32,
} from 'node:path';
import { fileURLToPath } from 'node:url';

import { packageDirectorySync } from 'package-directory';

/** Why a part is missing; `fault` ones are always warned about. */
export interface Missing {
  missing: string;
  fault?: true;
}

/**
 * The path `from` names: a file URL (`import.meta.url`) or a path.
 *
 * @param from - `composeContent`'s `from`.
 * @returns An absolute path.
 */
export function fromPath(from: string): string {
  return from.startsWith('file:') ? fileURLToPath(from) : resolve(from);
}

/**
 * The root of the package a path lies in (the nearest folder at or above
 * it with a `package.json`), or the path's own folder when there is none.
 *
 * @param path - An absolute path.
 * @returns The package root.
 */
export function packageRootOf(path: string): string {
  return packageDirectorySync({ cwd: path }) ?? dirname(path);
}

/**
 * A package's folder directly under a `node_modules` directory.
 *
 * @param pkg - The package name.
 * @param nodeModules - The `node_modules` directory (or a global root).
 * @returns The folder, when it has a `package.json`.
 */
export function packageIn(
  pkg: string,
  nodeModules: string,
): string | undefined {
  const dir = join(nodeModules, pkg);
  return existsSync(join(dir, 'package.json')) ? dir : undefined;
}

/**
 * A package's folder as seen from `start`: the first
 * `node_modules/<pkg>` at or above it (how Node finds a dependency).
 *
 * @param pkg - The package name.
 * @param start - Where to start (the path `from` names).
 * @returns The folder, or `undefined` when the package isn't installed.
 */
export function packageFrom(pkg: string, start: string): string | undefined {
  for (let dir = start; ; dir = dirname(dir)) {
    const found = packageIn(pkg, join(dir, 'node_modules'));
    if (found) return found;
    if (dirname(dir) === dir) return undefined;
  }
}

/** Whether a `ref` is a path (contains `/` or ends in `.md`), not a name. */
export function isPathRef(ref: string): boolean {
  return ref.includes('/') || ref.endsWith('.md');
}

/**
 * Whether `path` lies inside `dir` (or is `dir`).
 *
 * @param dir - Absolute folder.
 * @param path - Absolute path.
 * @returns `true` when inside.
 */
export function isInside(dir: string, path: string): boolean {
  const rel = relative(dir, path);
  // `..notes.md` is inside; only a `..` segment leaves.
  return rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

/**
 * The file a `ref` names inside a package: a path `ref` as given, a name
 * through the package's `jeeves.content` map. Absolute paths and `..`
 * segments that leave the folder are rejected (a fault).
 *
 * @param dir - The package's folder.
 * @param ref - The part's `ref`.
 * @returns The absolute file path, or why the part is missing.
 */
export function partFile(dir: string, ref: string): string | Missing {
  let path = ref;
  if (!isPathRef(ref)) {
    let mapped: unknown;
    try {
      const manifest = JSON.parse(
        readFileSync(join(dir, 'package.json'), 'utf8'),
      ) as { jeeves?: { content?: unknown } };
      const map = manifest.jeeves?.content;
      // Inherited members (`toString`) are not strings, so need no own-check.
      mapped =
        typeof map === 'object' && map !== null && !Array.isArray(map)
          ? (map as Record<string, unknown>)[ref]
          : undefined;
    } catch {
      return { missing: 'package.json is unreadable', fault: true };
    }
    if (typeof mapped !== 'string' || mapped === '')
      return { missing: `no part "${ref}" in jeeves.content` };
    path = mapped;
  }
  if (posix.isAbsolute(path) || win32.isAbsolute(path))
    return { missing: `absolute path ${path} rejected`, fault: true };
  const file = resolve(dir, path);
  if (!isInside(dir, file))
    return {
      missing: `path ${path} leaves the package; rejected`,
      fault: true,
    };
  return file;
}
