/**
 * Process helpers for the packed-consumer check: run node and npm without a
 * shell, type-check a consumer project, and fail with a message.
 *
 * @module
 */

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

/** The repository root. */
export const repo = resolve(import.meta.dirname, '..', '..');

/** The repository's own TypeScript compiler. */
const tsc = join(repo, 'node_modules', 'typescript', 'bin', 'tsc');

/**
 * npm's CLI script, run through node. On Windows `npm` is a `.cmd` shim
 * that needs a shell, and passing arguments through a shell is deprecated
 * (DEP0190) and splits `-e` code at its spaces; npm ships beside node.
 */
const npmCli = join(
  dirname(process.execPath),
  'node_modules',
  'npm',
  'bin',
  'npm-cli.js',
);

/**
 * Run node with arguments, inheriting stderr; throws on a non-zero exit.
 *
 * @param args - Node arguments.
 * @param cwd - Working directory.
 * @param env - Extra environment variables.
 * @returns Standard output.
 */
export function node(
  args: string[],
  cwd: string,
  env: Record<string, string> = {},
): string {
  return execFileSync(process.execPath, args, {
    cwd,
    env: { ...process.env, ...env },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });
}

/**
 * Run npm, inheriting stderr; throws on a non-zero exit.
 *
 * @param args - npm arguments.
 * @param cwd - Working directory.
 * @returns Standard output.
 */
export function npm(args: string[], cwd: string): string {
  return existsSync(npmCli)
    ? node([npmCli, ...args], cwd)
    : execFileSync('npm', args, {
        cwd,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'inherit'],
      });
}

/** Quiet, script-free npm install flags. */
export const INSTALL_FLAGS = [
  'install',
  '--no-audit',
  '--no-fund',
  '--ignore-scripts',
  '--loglevel=error',
];

/**
 * Type-check a project with its own tsconfig, returning only errors in the
 * named package's declarations or the project's own files. Errors inside
 * third-party declarations (e.g. a peer's transitive dependency built for
 * another `@types/node`) are not this package's to fix.
 *
 * @param cwd - Project directory (holding `tsconfig.json`).
 * @param pkgName - This package's name.
 * @returns Error lines.
 */
export function ownTypeErrors(cwd: string, pkgName: string): string[] {
  let output = '';
  try {
    node([tsc, '-p', '.', '--pretty', 'false'], cwd);
  } catch (error) {
    output = (error as { stdout?: string }).stdout ?? '';
  }
  const ours = `node_modules/${pkgName}/`;
  return output
    .split(/\r?\n/)
    .filter((line) => / error TS\d+:/.test(line))
    .filter((line) => {
      const file = line.replace(/\\/g, '/');
      return !file.includes('node_modules/') || file.includes(ours);
    });
}

/**
 * Fail the check with a message.
 *
 * @param message - What failed.
 * @returns Never: exits with code 1.
 */
export function fail(message: string): never {
  console.error(`check-packed-consumer: FAIL: ${message}`);
  process.exit(1);
}

/**
 * Log a passed step.
 *
 * @param message - What passed.
 */
export function pass(message: string): void {
  console.log(`check-packed-consumer: ${message}`);
}
