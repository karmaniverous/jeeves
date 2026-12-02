/**
 * The repository's `package.json`, as the packed-consumer check reads it.
 *
 * @module
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { repo } from './exec.js';

/**
 * One `exports` entry: code entries have `import`; `/markdown` is types
 * only. (`./package.json` is a plain path string.)
 */
export interface ExportEntry {
  types: string;
  import?: string;
}

/** The fields of `package.json` the check uses. */
export interface PackageInfo {
  name: string;
  exports: Record<string, ExportEntry | string>;
  devDependencies: Record<string, string>;
  peerDependencies: Record<string, string>;
  jeeves: { content: Record<string, string> };
}

/** This package's `package.json`. */
export const pkg = JSON.parse(
  readFileSync(join(repo, 'package.json'), 'utf8'),
) as PackageInfo;

/**
 * The `import` path of a code export.
 *
 * @param subpath - Export key, e.g. `./catalog`.
 * @returns Its `import` path.
 */
export function importPath(subpath: string): string {
  const entry = pkg.exports[subpath] as ExportEntry | string | undefined;
  const path = typeof entry === 'object' ? entry.import : undefined;
  if (path === undefined) throw new Error(`${subpath} has no import path`);
  return path;
}
