/**
 * The service CLI's `status`, `config` and `config apply` against a real
 * local server (spec 5.11): bare requests unchanged without a catalog;
 * with one, the catalog client and an API key where the entries declare it.
 */
import { createServer } from 'node:http';
import { Readable } from 'node:stream';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { defineCatalog } from '../../catalog/defineCatalog.js';
import { standardEntries } from '../../catalog/standardEntries.js';
import type { AuthSpec } from '../../catalog/types.js';
import { fetchJson, postJson } from '../../plugin/http.js';
import { makeTestDescriptor } from '../../test/makeTestDescriptor.js';
import {
  type Seen,
  type ServiceCliServer,
  startServiceCliServer,
  STATUS,
} from '../../test/serviceCliServer.js';
import {
  createServiceCli,
  type ServiceCliOptions,
} from './createServiceCli.js';

const KEY = 'sk-test-0123456789';

let srv: ServiceCliServer;

beforeEach(async () => {
  srv = await startServiceCliServer();
});

afterEach(async () => {
  await srv.close();
});

/** Run a CLI command line. */
async function run(args: string[], options?: ServiceCliOptions): Promise<void> {
  await createServiceCli(makeTestDescriptor(), options).parseAsync(args, {
    from: 'user',
  });
}

/** A catalog of the standard entries with this auth. */
const catalogWith = (config: AuthSpec, status?: AuthSpec) =>
  defineCatalog(
    standardEntries('watcher', {
      auth: { config, ...(status ? { status } : {}) },
    }),
  );

/** A request as compared: method, URL, body and the headers that matter. */
const shape = ({ method, url, body, headers }: Seen) => ({
  method,
  url,
  body,
  contentType: headers['content-type'],
  authorization: headers.authorization,
  apiKey: headers['x-api-key'],
});

describe('without a catalog', () => {
  it('sends exactly what fetchJson and postJson send', async () => {
    const base = `http://127.0.0.1:${srv.port}`;
    await fetchJson(`${base}/status`);
    await fetchJson(`${base}/config?path=${encodeURIComponent('$.a b')}`);
    await postJson(`${base}/config/apply`, { patch: { a: 1 }, replace: true });
    await postJson(`${base}/config/apply`, { patch: {} });
    const direct = srv.seen.map(shape);
    srv.seen.length = 0;

    await run(['status', '-p', srv.port]);
    await run(['config', '$.a b', '-p', srv.port]);
    vi.spyOn(process, 'stdin', 'get').mockReturnValue(
      Readable.from([
        Buffer.from('{"a":1}'),
      ]) as unknown as typeof process.stdin,
    );
    await run(['config', 'apply', '-p', srv.port, '--replace']);
    vi.spyOn(process, 'stdin', 'get').mockReturnValue(
      Readable.from([]) as unknown as typeof process.stdin,
    );
    await run(['config', 'apply', '-p', srv.port]);

    expect(srv.seen.map(shape)).toEqual(direct);
    expect(process.exitCode).toBeUndefined();
  });

  it('has no --api-key option', async () => {
    await run(['status', '-p', srv.port, '--api-key', KEY]).catch(
      () => undefined,
    );
    expect(srv.seen).toHaveLength(0);
  });
});

describe('with a catalog', () => {
  it.each([
    [{ schemes: [{ in: 'bearer' }] }, { authorization: `Bearer ${KEY}` }, null],
    [
      {
        schemes: [
          { in: 'cookie', name: 's' },
          { in: 'header', name: 'X-API-Key' },
        ],
      },
      { apiKey: KEY },
      null,
    ],
    [{ schemes: [{ in: 'query', name: 'key' }] }, {}, KEY],
  ] as const)(
    'places the key where the entry declares (%j)',
    async (auth, headers, queryKey) => {
      const catalog = catalogWith(auth);
      await run(['config', '$.a', '-p', srv.port, '--api-key', KEY], {
        catalog,
      });
      const [request] = srv.seen;
      expect(shape(request)).toMatchObject({ method: 'GET', ...headers });
      const params = new URL(request.url, 'http://x').searchParams;
      expect(params.get('path')).toBe('$.a');
      expect(params.get('key')).toBe(queryKey);
      expect(srv.out.join('\n')).not.toContain(KEY);
    },
  );

  it('takes no key for an entry that declares only a cookie', () => {
    const catalog = catalogWith({ schemes: [{ in: 'cookie', name: 's' }] });
    const program = createServiceCli(makeTestDescriptor(), { catalog });
    const config = program.commands.find((c) => c.name() === 'config');
    expect(config?.options.map((o) => o.long)).not.toContain('--api-key');
  });

  it('sends config apply through the client, key on the entry that declares it only', async () => {
    const catalog = catalogWith({ schemes: [{ in: 'bearer' }] });
    vi.spyOn(process, 'stdin', 'get').mockReturnValue(
      Readable.from([
        Buffer.from('{"a":1}'),
      ]) as unknown as typeof process.stdin,
    );
    await run(
      ['config', 'apply', '-p', srv.port, '--replace', '--api-key', KEY],
      {
        catalog,
      },
    );
    vi.stubEnv('JEEVES_WATCHER_API_KEY', KEY);
    await run(['status', '-p', srv.port], { catalog });
    expect(srv.seen.map(shape)).toEqual([
      {
        method: 'POST',
        url: '/config/apply',
        body: '{"patch":{"a":1},"replace":true}',
        contentType: 'application/json',
        authorization: `Bearer ${KEY}`,
        apiKey: undefined,
      },
      expect.objectContaining({ url: '/status', authorization: undefined }),
    ]);
    expect(JSON.parse(srv.out[0])).toEqual({ applied: true, config: { a: 1 } });
    expect(JSON.parse(srv.out[1])).toEqual(STATUS);
  });

  it('falls back to JEEVES_<NAME>_API_KEY, and --api-key beats it', async () => {
    const catalog = catalogWith({ schemes: [{ in: 'bearer' }] });
    vi.stubEnv('JEEVES_WATCHER_API_KEY', 'from-env');
    await run(['config', '-p', srv.port], { catalog });
    await run(['config', '-p', srv.port, '--api-key', KEY], { catalog });
    vi.stubEnv('JEEVES_WATCHER_API_KEY', '');
    await run(['config', '-p', srv.port], { catalog });
    expect(srv.seen.map((s) => s.headers.authorization)).toEqual([
      'Bearer from-env',
      `Bearer ${KEY}`,
      undefined,
    ]);
  });

  it('takes no key when no entry declares auth', async () => {
    const catalog = catalogWith('none');
    vi.stubEnv('JEEVES_WATCHER_API_KEY', KEY);
    const program = createServiceCli(makeTestDescriptor(), { catalog });
    const status = program.commands.find((c) => c.name() === 'status');
    expect(status?.options.map((o) => o.long)).not.toContain('--api-key');
    await run(['config', '-p', srv.port], { catalog });
    expect(srv.seen[0].headers.authorization).toBeUndefined();
  });

  it('exits 1 with the status and code of a refused call, the key in no output', async () => {
    const catalog = catalogWith({ schemes: [{ in: 'bearer' }] });
    srv.refuse = { status: 401, message: `Key ${KEY} is not valid` };
    await run(['config', '-p', srv.port, '--api-key', KEY], { catalog });
    expect(process.exitCode).toBe(1);
    expect(srv.out).toEqual([
      'Config query failed: HTTP 401 ACME_NO: Key <redacted> is not valid',
    ]);
  });

  it('reports an unreachable service with the cause', async () => {
    const catalog = catalogWith('none');
    const closed = srv.port;
    await new Promise((done) => srv.server.close(done));
    srv.server = createServer();
    await run(['status', '-p', closed], { catalog });
    expect(process.exitCode).toBe(1);
    expect(srv.out[0]).toMatch(/^Service unreachable: status request failed: /);
  });

  it('throws when the catalog lacks a standard entry', () => {
    const catalog = defineCatalog(
      standardEntries('watcher', { auth: { config: 'none' } }).slice(0, 2),
    );
    expect(() => createServiceCli(makeTestDescriptor(), { catalog })).toThrow(
      /the catalog has no "configApply" entry/,
    );
  });
});
