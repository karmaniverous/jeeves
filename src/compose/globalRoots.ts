/**
 * Global npm root candidates for `composeContent` at runtime: an explicit
 * setting alone, or else the running Node's prefix, then `npm root -g`. Each
 * is resolved once per process, lazily, and logged once at `info`.
 *
 * @remarks
 * A service under NSSM or systemd may have no `npm` on its PATH, and with
 * nvm4w the `npm` found may belong to another Node, so `npm root -g` comes
 * last (spec 5.5). An explicit setting (`globalRoot`, `JEEVES_GLOBAL_ROOT`)
 * is the only candidate when given (spec 5.16, Q23); one that isn't a
 * directory is warned about once and global lookup is skipped. A candidate
 * resolves when it names an existing directory. When none resolves, global
 * lookup is skipped with one warning.
 *
 * @module
 */

import { statSync } from 'node:fs';
import { posix, resolve, win32 } from 'node:path';

import spawn from 'cross-spawn';

import type { ContentLogger } from './types.js';

/** Where a global root came from (named in the `info` log). */
export type GlobalRootSource =
  'globalRoot option' | 'JEEVES_GLOBAL_ROOT' | 'Node prefix' | 'npm root -g';

/** A resolved global root. */
export interface GlobalRoot {
  dir: string;
  source: GlobalRootSource;
}

/** What the resolver reads from its environment (replaced in tests). */
export interface GlobalRootDeps {
  env: NodeJS.ProcessEnv;
  execPath: string;
  platform: NodeJS.Platform;
  /** `npm root -g`'s output, or `undefined` when npm fails. */
  npmRootGlobal: () => Promise<string | undefined>;
}

/** The running process's environment. */
export const processGlobalRootDeps: GlobalRootDeps = {
  env: process.env,
  execPath: process.execPath,
  platform: process.platform,
  npmRootGlobal: () => runNpmRootGlobal(),
};

/**
 * Run `npm root -g`.
 *
 * @param spawnImpl - Process launcher (replaced in tests).
 * @param timeoutMs - How long to wait for npm.
 * @returns npm's answer, or `undefined` when npm fails or is too slow.
 */
export function runNpmRootGlobal(
  spawnImpl: (
    ...args: Parameters<typeof spawn>
  ) => ReturnType<typeof spawn> = spawn,
  timeoutMs = 15_000,
): Promise<string | undefined> {
  return new Promise((resolve) => {
    const child = spawnImpl('npm', ['root', '-g'], {
      stdio: ['ignore', 'pipe', 'ignore'],
      windowsHide: true,
    });
    // On Windows npm runs under `cmd.exe`; killing that leaves npm holding
    // stdout, so 'close' may never come. Settle on our own timer, and let go
    // of the pipe and the child so they can't keep this process alive.
    const timer = setTimeout(() => {
      child.kill();
      child.stdout?.destroy();
      child.unref();
      done(undefined);
    }, timeoutMs);
    timer.unref();
    function done(answer: string | undefined): void {
      clearTimeout(timer);
      resolve(answer);
    }
    let out = '';
    child.stdout?.on('data', (chunk: Buffer) => (out += chunk.toString()));
    child.on('error', () => {
      done(undefined);
    });
    child.on('close', (code) => {
      done(npmRootFrom(code, out));
    });
  });
}

/**
 * `npm root -g`'s answer from its exit code and output.
 *
 * @param code - Exit code (`null` when killed, e.g. on timeout).
 * @param out - Standard output.
 * @returns The trimmed path, or `undefined` unless npm succeeded with one.
 */
export function npmRootFrom(
  code: number | null,
  out: string,
): string | undefined {
  const root = out.trim();
  return code === 0 && root !== '' ? root : undefined;
}

/**
 * The running Node's global `node_modules`: beside `node.exe` on Windows,
 * `<prefix>/lib/node_modules` elsewhere.
 *
 * @param execPath - `process.execPath`.
 * @param platform - `process.platform`.
 * @returns The directory (not checked).
 */
export function nodePrefixRoot(
  execPath: string,
  platform: NodeJS.Platform,
): string {
  const path = platform === 'win32' ? win32 : posix;
  const bin = path.dirname(execPath);
  return platform === 'win32'
    ? path.join(bin, 'node_modules')
    : path.join(path.dirname(bin), 'lib', 'node_modules');
}

/** Whether `dir` is an existing directory. */
function isDirectory(dir: string): boolean {
  try {
    return statSync(dir).isDirectory();
  } catch {
    return false;
  }
}

/** Resolves and remembers the global root candidates for one process. */
export interface GlobalRoots {
  /**
   * The candidates that resolve, in order, resolving lazily: `accept` is
   * called with each until it returns `true`. A setting (`setting`, else
   * `JEEVES_GLOBAL_ROOT`) is the only candidate, so nothing else is tried;
   * without one, `npm root -g` only runs when the Node prefix doesn't have
   * what is looked for.
   *
   * @param setting - The `globalRoot` option, if given.
   * @param logger - Where the first use of each root is logged.
   * @param accept - Whether this root has what the caller needs.
   * @returns The first accepted root, or `undefined`.
   */
  find: (
    setting: string | undefined,
    logger: ContentLogger,
    accept: (root: GlobalRoot) => boolean,
  ) => Promise<GlobalRoot | undefined>;
}

/**
 * Create the per-process global root resolver.
 *
 * @param deps - Environment (defaults to the running process).
 * @returns The resolver.
 */
export function createGlobalRoots(
  deps: GlobalRootDeps = processGlobalRootDeps,
): GlobalRoots {
  /** Candidate dir to whether it resolved (each checked once). */
  const resolved = new Map<string, boolean>();
  let npmRoot: Promise<string | undefined> | undefined;
  let warnedNone = false;

  /** Check a candidate once, logging its first resolution or failure. */
  const check = (
    candidate: GlobalRoot,
    logger: ContentLogger,
  ): GlobalRoot | undefined => {
    const key = `${candidate.source}\0${candidate.dir}`;
    let ok = resolved.get(key);
    if (ok === undefined) {
      ok = isDirectory(candidate.dir);
      resolved.set(key, ok);
      if (ok)
        logger.info(
          `jeeves content: global root ${candidate.dir} (${candidate.source})`,
        );
      else if (candidate.source !== 'Node prefix')
        logger.warn(
          `jeeves content: global root ${candidate.dir} (${candidate.source}) is not a directory; skipped`,
        );
    }
    return ok ? candidate : undefined;
  };

  return {
    find: async (setting, logger, accept) => {
      const explicit: GlobalRoot | undefined =
        setting !== undefined
          ? { dir: resolve(setting), source: 'globalRoot option' }
          : deps.env.JEEVES_GLOBAL_ROOT
            ? {
                dir: resolve(deps.env.JEEVES_GLOBAL_ROOT),
                source: 'JEEVES_GLOBAL_ROOT',
              }
            : undefined;
      const prefix: GlobalRoot = {
        dir: nodePrefixRoot(deps.execPath, deps.platform),
        source: 'Node prefix',
      };
      const tried = new Set<string>();
      const seen = { resolved: false };
      const attempt = (candidate: GlobalRoot): GlobalRoot | undefined => {
        if (tried.has(candidate.dir)) return undefined;
        tried.add(candidate.dir);
        const root = check(candidate, logger);
        if (root) seen.resolved = true;
        return root && accept(root) ? root : undefined;
      };
      // An explicit setting is the only candidate (spec 5.16, Q23): nothing
      // else is tried, so `npm root -g` never runs.
      if (explicit) return attempt(explicit);
      const early = attempt(prefix);
      if (early) return early;
      npmRoot ??= deps.npmRootGlobal();
      const npmDir = await npmRoot;
      const found =
        npmDir === undefined
          ? undefined
          : attempt({ dir: resolve(npmDir), source: 'npm root -g' });
      if (!seen.resolved && !warnedNone) {
        warnedNone = true;
        logger.warn(
          'jeeves content: no global npm root found (globalRoot, JEEVES_GLOBAL_ROOT, Node prefix, npm root -g); global lookup skipped',
        );
      }
      return found;
    },
  };
}
