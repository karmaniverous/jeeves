/**
 * Runtime Node.js version floor check.
 *
 * @module
 */

import { lt } from 'semver';

/** Minimum supported Node.js version: `engines.node` in `package.json`. */
const MIN_NODE_VERSION = '24.22.2';

/**
 * Check that the running Node.js version meets the minimum requirement.
 * Prints an error and exits with code 1 if the check fails.
 */
export function checkNodeVersion(): void {
  if (lt(process.versions.node, MIN_NODE_VERSION)) {
    console.error(
      `Error: jeeves requires Node.js >= ${MIN_NODE_VERSION}. Current: ${process.versions.node}`,
    );
    process.exit(1);
  }
}
