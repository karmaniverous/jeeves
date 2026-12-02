/**
 * Bare packages an entry point's packed code reaches, read from the emitted
 * ESM files (static and dynamic imports, transitively through relative
 * modules).
 *
 * @module
 */

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import { packageNameOf } from '../../rollup-plugin-entry-deps.js';

/** Static and dynamic import specifiers in an ESM file. */
const IMPORT_RE = /(?:\bfrom\s*|\bimport\s*\(?\s*)['"]([^'"]+)['"]/g;

/**
 * Bare packages an entry point's packed code reaches: its own imports and
 * those of every relative module it imports, transitively.
 *
 * @param file - The entry point's `.js` file.
 * @returns Package names (Node built-ins excluded).
 */
export function reachedPackages(file: string): Set<string> {
  const seen = new Set<string>();
  const packages = new Set<string>();
  const visit = (path: string): void => {
    if (seen.has(path)) return;
    seen.add(path);
    for (const [, spec] of readFileSync(path, 'utf8').matchAll(IMPORT_RE)) {
      if (spec.startsWith('.')) visit(resolve(dirname(path), spec));
      else if (!spec.startsWith('node:')) packages.add(packageNameOf(spec));
    }
  };
  visit(file);
  return packages;
}
