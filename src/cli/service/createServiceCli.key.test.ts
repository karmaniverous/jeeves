/**
 * The service CLI's key per command (spec 5.16, Q25b) and `apiKey`, which
 * lets a component keep its own key flag, variable, extra key sources and
 * refusal hint (Q25c), against a real local server.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Option } from '@commander-js/extra-typings';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { defineCatalog } from '../../catalog/defineCatalog.js';
import { standardEntries } from '../../catalog/standardEntries.js';
import type { AuthSpec } from '../../catalog/types.js';
import { makeTestDescriptor } from '../../test/makeTestDescriptor.js';
import {
  type ServiceCliServer,
  startServiceCliServer,
} from '../../test/serviceCliServer.js';
import {
  createServiceCli,
  type ServiceCliOptions,
} from './createServiceCli.js';

const KEY = 'sk-test-0123456789';
const BEARER: AuthSpec = { schemes: [{ in: 'bearer' }] };

let srv: ServiceCliServer;
let dir: string;

beforeEach(async () => {
  srv = await startServiceCliServer();
  dir = mkdtempSync(join(tmpdir(), 'jeeves-cli-key-'));
  vi.stubEnv('JEEVES_WATCHER_API_KEY', '');
  vi.stubEnv('JEEVES_SERVER_KEY', '');
});

afterEach(async () => {
  await srv.close();
  rmSync(dir, { recursive: true, force: true });
});

/** Standard entries: `config` (and `configApply`) with this auth. */
const catalogWith = (config: AuthSpec, status?: AuthSpec) =>
  defineCatalog(
    standardEntries('watcher', {
      auth: { config, ...(status ? { status } : {}) },
    }),
  );

const program = (options?: ServiceCliOptions) =>
  createServiceCli(makeTestDescriptor(), options);

/** Long option names of a command (`config apply` as `['config', 'apply']`). */
function longs(options: ServiceCliOptions, ...path: string[]): string[] {
  let command = program(options) as {
    commands: readonly { name: () => string }[];
  };
  for (const name of path)
    command = command.commands.find((c) => c.name() === name) as never;
  return (command as unknown as { options: { long?: string }[] }).options.map(
    (o) => o.long ?? '',
  );
}

async function run(args: string[], options?: ServiceCliOptions) {
  await program(options).parseAsync(args, { from: 'user' });
}

/** jeeves-server's contract, kept through `apiKey` (spec 5.16). */
const serverContract = (hint = vi.fn((s: number) => `try -c (${String(s)})`)) =>
  ({
    catalog: catalogWith(BEARER),
    apiKey: {
      flags: '--key <key>',
      envVar: 'JEEVES_SERVER_KEY',
      options: [new Option('-c, --config <path>', 'Config file to read')],
      resolve: (opts: Record<string, unknown>) =>
        typeof opts.config === 'string'
          ? (JSON.parse(readFileSync(opts.config, 'utf8')) as { key?: string })
              .key
          : undefined,
      hint,
    },
  }) satisfies ServiceCliOptions;

describe('--api-key per command (Q25b)', () => {
  it('only config and config apply take it when only they declare auth', () => {
    const options = { catalog: catalogWith(BEARER) };
    expect(longs(options, 'status')).not.toContain('--api-key');
    expect(longs(options, 'config')).toContain('--api-key');
    expect(longs(options, 'config', 'apply')).toContain('--api-key');
  });

  it('status takes it when its entry declares auth', () => {
    const options = { catalog: catalogWith('none', BEARER) };
    expect(longs(options, 'status')).toContain('--api-key');
    expect(longs(options, 'config')).not.toContain('--api-key');
  });

  it('a command without a key ignores the variable', async () => {
    vi.stubEnv('JEEVES_WATCHER_API_KEY', KEY);
    await run(['status', '-p', srv.port], { catalog: catalogWith(BEARER) });
    expect(srv.seen[0].headers.authorization).toBeUndefined();
  });
});

describe('apiKey (Q25c)', () => {
  it.each([
    ['flags', { flags: '--key <key>' }, ['--key'], ['--api-key']],
    [
      'options',
      { options: [new Option('-c, --config <path>')] },
      ['--api-key', '--config'],
      [],
    ],
    ['envVar', { envVar: 'JEEVES_SERVER_KEY' }, ['--api-key'], []],
  ] as const)('%s changes only what it names', (_, apiKey, present, absent) => {
    const options = { catalog: catalogWith(BEARER), apiKey };
    const config = longs(options, 'config');
    for (const long of present) expect(config).toContain(long);
    for (const long of absent) expect(config).not.toContain(long);
    expect(longs(options, 'status')).not.toContain(present[0]);
    expect(config).toContain('--port');
  });

  it('adds the extra options to config and config apply, not status', () => {
    const options = {
      catalog: catalogWith(BEARER),
      apiKey: { options: [new Option('-c, --config <path>')] },
    };
    expect(longs(options, 'config')).toContain('--config');
    expect(longs(options, 'config', 'apply')).toContain('--config');
    expect(longs(options, 'status')).not.toContain('--config');
  });

  it.each([
    ['flags', { flags: '-p, --pass <key>' }],
    ['options', { options: [new Option('-f, --from <path>')] }],
    ['options', { options: [new Option('--replace <x>')] }],
  ] as const)(
    'throws a TypeError for %s clashing with a command option',
    (_, apiKey) => {
      const create = () => program({ catalog: catalogWith(BEARER), apiKey });
      expect(create).toThrow(TypeError);
      expect(create).toThrow(/^createServiceCli: apiKey .*conflicting flag/);
    },
  );

  it('names its variable in the help', () => {
    const help = program({
      catalog: catalogWith(BEARER),
      apiKey: { flags: '--key <key>', envVar: 'JEEVES_SERVER_KEY' },
    })
      .commands.find((c) => c.name() === 'config')
      ?.helpInformation();
    expect(help).toContain('--key <key>');
    expect(help).toContain('API key (default: $JEEVES_SERVER_KEY)');
  });

  it('takes the flag, then the variable, then resolve; each source sent and in no output', async () => {
    const file = join(dir, 'config.json');
    writeFileSync(file, JSON.stringify({ key: 'from-file' }));
    const options = serverContract();
    vi.stubEnv('JEEVES_WATCHER_API_KEY', 'wrong-variable');
    await run(['config', '-p', srv.port, '-c', file], options);
    vi.stubEnv('JEEVES_SERVER_KEY', 'from-env');
    await run(['config', '-p', srv.port, '-c', file], options);
    await run(['config', '-p', srv.port, '-c', file, '--key', KEY], options);
    vi.stubEnv('JEEVES_SERVER_KEY', '');
    await run(['config', '-p', srv.port], options);
    expect(srv.seen.map((s) => s.headers.authorization)).toEqual([
      'Bearer from-file',
      'Bearer from-env',
      `Bearer ${KEY}`,
      undefined,
    ]);
    expect(srv.out.join('\n')).not.toMatch(/from-file|from-env|sk-test/);
  });

  it('calls resolve only when the flag and the variable give nothing', async () => {
    const resolve = vi.fn(() => 'from-resolve');
    const options = { catalog: catalogWith(BEARER), apiKey: { resolve } };
    await run(['config', '-p', srv.port, '--api-key', KEY], options);
    vi.stubEnv('JEEVES_WATCHER_API_KEY', 'from-env');
    await run(['config', '-p', srv.port], options);
    expect(resolve).not.toHaveBeenCalled();
    vi.stubEnv('JEEVES_WATCHER_API_KEY', '');
    await run(['config', 'apply', '-p', srv.port, '-f', writePatch()], options);
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(srv.seen[2].headers.authorization).toBe('Bearer from-resolve');
  });

  it.each([401, 403])(
    'prints the hint after a %i, key redacted, error text unchanged',
    async (status) => {
      const hint = vi.fn((s: number) => `Hint ${String(s)} for ${KEY}`);
      srv.refuse = { status, message: `Key ${KEY} refused` };
      await run(['config', '-p', srv.port, '--key', KEY], serverContract(hint));
      expect(process.exitCode).toBe(1);
      expect(srv.out).toEqual([
        `Config query failed: HTTP ${String(status)} ACME_NO: Key <redacted> refused`,
        `Hint ${String(status)} for <redacted>`,
      ]);
      expect(hint).toHaveBeenCalledWith(status, { keySent: true });
    },
  );

  it('tells the hint no key was sent', async () => {
    const hint = vi.fn(() => 'hint');
    srv.refuse = { status: 401, message: 'no key' };
    await run(['config', '-p', srv.port], serverContract(hint));
    expect(hint).toHaveBeenCalledWith(401, { keySent: false });
    expect(srv.out).toEqual([
      'Config query failed: HTTP 401 ACME_NO: no key',
      'hint',
    ]);
  });

  it.each([404, 500])('prints no hint after a %i', async (status) => {
    const hint = vi.fn(() => 'hint');
    srv.refuse = { status, message: 'no' };
    await run(['config', '-p', srv.port, '--key', KEY], serverContract(hint));
    expect(srv.out).toHaveLength(1);
    expect(hint).not.toHaveBeenCalled();
  });

  it('never calls resolve for a command whose entry takes no key', async () => {
    const resolve = vi.fn(() => Promise.reject(new Error('unreadable')));
    const options = { catalog: catalogWith(BEARER), apiKey: { resolve } };
    await run(['status', '-p', srv.port], options);
    expect(resolve).not.toHaveBeenCalled();
    expect(process.exitCode).toBeUndefined();
    expect(srv.seen).toHaveLength(1);
  });

  it('reports a failing resolve as the command failure', async () => {
    const options = {
      catalog: catalogWith(BEARER),
      apiKey: { resolve: () => Promise.reject(new Error('unreadable')) },
    };
    await run(['config', '-p', srv.port], options);
    expect(process.exitCode).toBe(1);
    expect(srv.out).toEqual(['Config query failed: unreadable']);
    expect(srv.seen).toHaveLength(0);
  });

  it.each([
    ['createServiceCli: apiKey needs catalog', { apiKey: {} }],
    [
      'createServiceCli: apiKey.flags must be commander flags',
      { catalog: catalogWith(BEARER), apiKey: { flags: '--key' } },
    ],
    [
      'createServiceCli: apiKey.flags must be commander flags',
      { catalog: catalogWith(BEARER), apiKey: { flags: '--no-key <k>' } },
    ],
    [
      'createServiceCli: apiKey.flags must be commander flags',
      { catalog: catalogWith(BEARER), apiKey: { flags: 'key <k>' } },
    ],
    [
      'createServiceCli: (options) Unrecognized key: "extra"',
      { catalog: catalogWith(BEARER), extra: 1 },
    ],
    [
      'createServiceCli: apiKey.envVar must be an environment variable name',
      { catalog: catalogWith(BEARER), apiKey: { envVar: 'A-B' } },
    ],
    [
      'createServiceCli: apiKey.options.0 must be commander Option objects',
      { catalog: catalogWith(BEARER), apiKey: { options: [{}] } },
    ],
    [
      'createServiceCli: apiKey.resolve must be a function',
      { catalog: catalogWith(BEARER), apiKey: { resolve: 'x' } },
    ],
    [
      'createServiceCli: apiKey.hint must be a function',
      { catalog: catalogWith(BEARER), apiKey: { hint: 1 } },
    ],
    ['createServiceCli: catalog must come from defineCatalog', { catalog: {} }],
  ])('throws a TypeError: %s', (message, options) => {
    expect(() => program(options as ServiceCliOptions)).toThrow(TypeError);
    expect(() => program(options as ServiceCliOptions)).toThrow(message);
  });
});

function writePatch(): string {
  const file = join(dir, 'patch.json');
  writeFileSync(file, '{"a":1}');
  return file;
}
