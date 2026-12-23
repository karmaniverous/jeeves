/**
 * The global root resolution order (an explicit setting alone; else Node
 * prefix, then `npm root -g`), each candidate's one `info` log, a package
 * missing from one candidate found in the next, and no candidate falling
 * back to local with one warning.
 *
 * @module
 */

import { rmSync } from 'node:fs';
import { isAbsolute, join, posix, win32 } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { packageSource } from '../content/sources.js';
import { composeContent, resetComposeContent } from './composeContent.js';
import {
  nodePrefixRoot,
  npmRootFrom,
  processGlobalRootDeps,
  runNpmRootGlobal,
} from './globalRoots.js';
import {
  createFixture,
  type Fixture,
  recordingLogger,
} from './testFixtures.js';

let fx: Fixture;
let logger: ReturnType<typeof recordingLogger>;
let npmCalls: number;

/** Install `@fixture/<name>` under `root` with one part saying where it is. */
function install(root: string, name: string): void {
  fx.write(`${root}/@fixture/${name}/package.json`, '{}');
  fx.write(`${root}/@fixture/${name}/a.md`, `${name} in ${root}\n`);
}

const WIN = process.platform === 'win32';
/** The fixture's Node prefix root, laid out for this platform. */
const PREFIX = WIN ? 'prefix/node_modules' : 'prefix/lib/node_modules';

/** Reset with a Node prefix under `prefix/` and npm answering `npm/`. */
function reset(env: NodeJS.ProcessEnv, npm: string | null = 'npm'): void {
  npmCalls = 0;
  resetComposeContent({
    env,
    execPath: WIN
      ? join(fx.root, 'prefix', 'node.exe')
      : join(fx.root, 'prefix', 'bin', 'node'),
    platform: process.platform,
    npmRootGlobal: () => {
      npmCalls++;
      return Promise.resolve(npm === null ? undefined : join(fx.root, npm));
    },
  });
}

beforeEach(() => {
  fx = createFixture();
  logger = recordingLogger();
  install('setting', 'in-setting');
  install(PREFIX, 'in-prefix');
  install('npm', 'in-npm');
  install('app/node_modules', 'in-npm');
  install('app/node_modules', 'local-only');
});
afterEach(() => {
  fx.remove();
});

const read = (name: string, globalRoot?: string) =>
  composeContent([packageSource(`@fixture/${name}`, 'a.md')], {
    context: 'runtime',
    from: fx.from,
    globalRoot,
    logger,
  });

describe('global roots', () => {
  it('without a setting, tries the Node prefix, then npm root -g', async () => {
    reset({});
    expect(await read('in-prefix')).toBe(`in-prefix in ${PREFIX}\n`);
    expect(npmCalls).toBe(0);
    expect(await read('in-npm')).toBe('in-npm in npm\n');
    expect(await read('in-npm')).toBe('in-npm in npm\n');
    expect(npmCalls).toBe(1);
    expect(logger.infos).toEqual([
      `jeeves content: global root ${join(fx.root, PREFIX)} (Node prefix)`,
      `jeeves content: global root ${join(fx.root, 'npm')} (npm root -g)`,
    ]);
    expect(logger.warns).toEqual([]);
  });

  it.each([
    ['the globalRoot option', {}, 'setting', 'globalRoot option'],
    [
      'JEEVES_GLOBAL_ROOT',
      { JEEVES_GLOBAL_ROOT: 'setting' },
      undefined,
      'JEEVES_GLOBAL_ROOT',
    ],
  ] as const)(
    '%s is the only candidate: npm root -g never runs (spec 5.16, Q23)',
    async (_, env, option, source) => {
      reset(
        Object.fromEntries(
          Object.entries(env).map(([k, v]) => [k, join(fx.root, v)]),
        ),
      );
      const setting = option && join(fx.root, option);
      expect(await read('in-setting', setting)).toBe('in-setting in setting\n');
      // Under the npm root and locally: found locally, not under npm's root.
      expect(await read('in-npm', setting)).toBe(
        'in-npm in app/node_modules\n',
      );
      // Only under the Node prefix: missing.
      expect(await read('in-prefix', setting)).toBe('');
      expect(npmCalls).toBe(0);
      expect(logger.infos).toEqual([
        `jeeves content: global root ${join(fx.root, 'setting')} (${source})`,
      ]);
    },
  );

  it('the option beats JEEVES_GLOBAL_ROOT', async () => {
    reset({ JEEVES_GLOBAL_ROOT: join(fx.root, 'nowhere') });
    expect(await read('in-setting', join(fx.root, 'setting'))).toBe(
      'in-setting in setting\n',
    );
    expect(logger.warns).toEqual([]);
  });

  it('a setting that is not a directory is warned about once and global lookup is skipped', async () => {
    reset({ JEEVES_GLOBAL_ROOT: join(fx.root, 'nowhere') });
    expect(await read('in-npm')).toBe('in-npm in app/node_modules\n');
    expect(await read('in-npm')).toBe('in-npm in app/node_modules\n');
    expect(npmCalls).toBe(0);
    expect(logger.infos).toEqual([]);
    expect(logger.warns).toEqual([
      expect.stringMatching(
        /nowhere \(JEEVES_GLOBAL_ROOT\) is not a directory; skipped$/,
      ),
    ]);
  });

  it('no candidate resolving falls back to local with one warning', async () => {
    reset({}, null);
    rmSync(join(fx.root, 'prefix'), { recursive: true });
    expect(await read('local-only')).toBe('local-only in app/node_modules\n');
    expect(await read('local-only')).toBe('local-only in app/node_modules\n');
    expect(logger.warns).toEqual([
      expect.stringContaining('no global npm root found'),
    ]);
    expect(logger.infos).toEqual([]);
  });

  it('a package in no global root is found locally', async () => {
    reset({});
    expect(await read('local-only')).toBe('local-only in app/node_modules\n');
    expect(npmCalls).toBe(1);
  });

  it('npm root -g naming an already tried root is not tried again', async () => {
    reset({}, PREFIX);
    expect(await read('local-only')).toBe('local-only in app/node_modules\n');
    expect(logger.infos).toHaveLength(1);
  });

  it.each([
    ['win32', 'C:\\nodejs\\node.exe', win32.join('C:\\nodejs', 'node_modules')],
    [
      'linux',
      '/usr/local/bin/node',
      posix.join('/usr/local', 'lib', 'node_modules'),
    ],
  ] as const)('the Node prefix on %s', (platform, execPath, expected) => {
    expect(nodePrefixRoot(execPath, platform)).toBe(expected);
  });

  it('npm root -g runs on this machine', async () => {
    // A busy machine can pass the default limit, so the test's own applies.
    const root = await runNpmRootGlobal(undefined, 60_000);
    // npm prints the path and a newline; only the trimmed path comes back.
    expect(root).toBe(root?.trim());
    expect(isAbsolute(root ?? '')).toBe(true);
  });

  it('npm root -g with no npm on the PATH gives undefined', async () => {
    const saved = { PATH: process.env.PATH, Path: process.env.Path };
    process.env.PATH = '';
    process.env.Path = '';
    try {
      expect(await processGlobalRootDeps.npmRootGlobal()).toBeUndefined();
    } finally {
      process.env.PATH = saved.PATH;
      process.env.Path = saved.Path;
    }
  });
});

describe('npmRootFrom', () => {
  it.each([
    [0, ' /usr/lib/node_modules\n', '/usr/lib/node_modules'],
    [0, '  \n', undefined],
    [1, '/usr/lib/node_modules\n', undefined],
    [null, '/usr/lib/node_modules', undefined],
  ] as const)('exit %s with %j', (code, out, expected) => {
    expect(npmRootFrom(code, out)).toBe(expected);
  });
});
