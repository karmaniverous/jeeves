/**
 * The config handlers' `redact` option (spec 5.9): response redaction,
 * redaction before JSONPath, consumer `$secrets` without the option, and the
 * refused write-back of the marker (Q14).
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { init, resetInit } from '../init';
import { makeTestDescriptor } from '../test/makeTestDescriptor';
import {
  createConfigApplyHandler,
  JEEVES_CONFIG_REDACTED_WRITE,
} from './configApplyHandler';
import { createConfigQueryHandler } from './configQuery';
import { REDACTED } from './redactConfig';

const config = {
  port: 1934,
  keys: { alice: { key: 'k-alice' }, bob: { key: 'k-bob' } },
  api: { apiKey: 'k-api' },
  consumers: { c: { $secrets: ['key'], key: 'k-consumer', label: 'x' } },
};
const redact = { paths: ['keys.*.key', 'api.apiKey'] };

describe('createConfigQueryHandler redaction', () => {
  it('redacts the whole response with the option', async () => {
    const handler = createConfigQueryHandler(() => config, { redact });
    const { status, body } = await handler({});
    expect(status).toBe(200);
    expect(body).toEqual({
      port: 1934,
      keys: { alice: { key: REDACTED }, bob: { key: REDACTED } },
      api: { apiKey: REDACTED },
      consumers: { c: { $secrets: ['key'], key: REDACTED, label: 'x' } },
    });
  });

  it.each([
    ['$.keys', [{ alice: { key: REDACTED }, bob: { key: REDACTED } }]],
    ['$..key', [REDACTED, REDACTED, REDACTED]],
    ['$.keys.alice.key', [REDACTED]],
    ['$.consumers.c.key', [REDACTED]],
    ['$.api', [{ apiKey: REDACTED }]],
  ])('redacts before JSONPath: %s', async (path, result) => {
    const handler = createConfigQueryHandler(() => config, { redact });
    expect((await handler({ path })).body).toEqual({
      result,
      count: result.length,
    });
  });

  it('without the option redacts only consumer $secrets', async () => {
    const handler = createConfigQueryHandler(() => config);
    const body = (await handler({})).body as typeof config;
    expect(body.keys.alice.key).toBe('k-alice');
    expect(body.consumers.c.key).toBe(REDACTED);
    expect((await handler({ path: '$.consumers.c.key' })).body).toEqual({
      result: [REDACTED],
      count: 1,
    });
  });

  it('without the option and no consumers key, responses are byte-identical', async () => {
    const plain = { port: 1, keys: { a: { key: 'k' } }, list: [1, 'x', null] };
    const handler = createConfigQueryHandler(() => plain);
    expect(JSON.stringify((await handler({})).body)).toBe(
      JSON.stringify(plain),
    );
    expect(JSON.stringify((await handler({ path: '$.keys' })).body)).toBe(
      JSON.stringify({ result: [plain.keys], count: 1 }),
    );
  });

  it('uses a custom marker and never changes the config it is given', async () => {
    const before = JSON.stringify(config);
    const handler = createConfigQueryHandler(() => config, {
      redact: { ...redact, marker: '***' },
    });
    const body = (await handler({})).body as typeof config;
    expect(body.api.apiKey).toBe('***');
    expect(body.consumers.c.key).toBe('***');
    expect(JSON.stringify(config)).toBe(before);
  });

  it('rejects an invalid option at creation', () => {
    expect(() =>
      createConfigQueryHandler(() => config, { redact: { paths: ['a..b'] } }),
    ).toThrow(TypeError);
  });
});

const schema = z.object({
  port: z.number(),
  keys: z.record(z.string(), z.object({ key: z.string() })).optional(),
  api: z.object({ apiKey: z.string() }).optional(),
  consumers: z.record(z.string(), z.record(z.string(), z.unknown())).optional(),
});

describe('createConfigApplyHandler redaction', () => {
  let testDir: string;
  let configPath: string;

  beforeEach(() => {
    testDir = join(
      tmpdir(),
      `jeeves-redact-test-${String(Date.now())}-${String(Math.random()).slice(2, 8)}`,
    );
    const configDir = join(testDir, 'config');
    mkdirSync(join(configDir, 'jeeves-watcher'), { recursive: true });
    configPath = join(configDir, 'jeeves-watcher', 'config.json');
    writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n');
    init({ workspacePath: join(testDir, 'workspace'), configRoot: configDir });
  });

  afterEach(() => {
    resetInit();
    rmSync(testDir, { recursive: true, force: true });
  });

  const descriptor = (onConfigApply?: () => Promise<void>) =>
    makeTestDescriptor({
      configSchema: schema,
      initTemplate: () => ({ port: 1934 }),
      startCommand: (cp: string) => ['node', 'index.js', '-c', cp],
      onConfigApply,
    });
  const onDisk = () => readFileSync(configPath, 'utf8');

  it('redacts the response config with the option, and writes real values', async () => {
    const handler = createConfigApplyHandler(descriptor(), undefined, {
      redact,
    });
    const { status, body } = await handler({ patch: { port: 1935 } });
    expect(status).toBe(200);
    const sent = (body as { config: typeof config }).config;
    expect(sent.port).toBe(1935);
    expect(sent.keys.alice.key).toBe(REDACTED);
    expect(sent.api.apiKey).toBe(REDACTED);
    expect(sent.consumers.c.key).toBe(REDACTED);
    expect(JSON.parse(onDisk())).toMatchObject({
      port: 1935,
      keys: { alice: { key: 'k-alice' } },
      consumers: { c: { key: 'k-consumer' } },
    });
  });

  it('redacts the response when onConfigApply throws, too', async () => {
    const handler = createConfigApplyHandler(
      descriptor(() => Promise.reject(new Error('reload failed'))),
      undefined,
      { redact },
    );
    const { body } = await handler(
      { patch: { port: 1935 } },
      {
        error: () => undefined,
      },
    );
    expect(body).toMatchObject({
      warning: expect.any(String) as string,
      config: {
        api: { apiKey: REDACTED },
        consumers: { c: { key: REDACTED } },
      },
    });
  });

  it('without the option redacts only consumer $secrets in the response', async () => {
    const handler = createConfigApplyHandler(descriptor());
    const sent = (
      (await handler({ patch: { port: 1935 } })).body as {
        config: typeof config;
      }
    ).config;
    expect(sent.api.apiKey).toBe('k-api');
    expect(sent.consumers.c.key).toBe(REDACTED);
  });

  it('without the option and no consumers key, the response is byte-identical', async () => {
    writeFileSync(
      configPath,
      JSON.stringify({ port: 1, api: { apiKey: 'k' } }),
    );
    const handler = createConfigApplyHandler(descriptor());
    const { body } = await handler({ patch: { port: 2 } });
    expect(JSON.stringify(body)).toBe(
      JSON.stringify({
        applied: true,
        config: { port: 2, api: { apiKey: 'k' } },
      }),
    );
  });

  it('refuses a round trip that writes the marker back (400, each path named, nothing written)', async () => {
    const before = onDisk();
    const handler = createConfigApplyHandler(descriptor(), undefined, {
      redact,
    });
    const query = createConfigQueryHandler(() => config, { redact });
    const fetched = (await query({})).body as typeof config;
    const { status, body } = await handler({
      patch: { ...fetched, port: 1935 },
      replace: true,
    });
    expect(status).toBe(400);
    expect(body).toMatchObject({
      statusCode: 400,
      code: JEEVES_CONFIG_REDACTED_WRITE,
      message:
        'The patch writes the redaction marker back at: api.apiKey, consumers.c.key, keys.alice.key, keys.bob.key',
    });
    expect(onDisk()).toBe(before);
  });

  it('counts a consumer secret listed only in the file', async () => {
    const before = onDisk();
    const handler = createConfigApplyHandler(descriptor(), undefined, {
      redact: { paths: [] },
    });
    const { status, body } = await handler({
      patch: { consumers: { c: { key: REDACTED } } },
    });
    expect(status).toBe(400);
    expect((body as { message: string }).message).toMatch(/consumers\.c\.key$/);
    expect(onDisk()).toBe(before);
  });

  it('counts a consumer secret listed only in the file, also with replace', async () => {
    const before = onDisk();
    const handler = createConfigApplyHandler(descriptor(), undefined, {
      redact: { paths: [] },
    });
    const { status } = await handler({
      patch: { port: 1, consumers: { c: { key: REDACTED } } },
      replace: true,
    });
    expect(status).toBe(400);
    expect(onDisk()).toBe(before);
  });

  it('accepts the marker at a path that is not redacted', async () => {
    const handler = createConfigApplyHandler(descriptor(), undefined, {
      redact,
    });
    const { status } = await handler({
      patch: { consumers: { d: { note: REDACTED } } },
    });
    expect(status).toBe(200);
    expect(JSON.parse(onDisk())).toMatchObject({
      consumers: { d: { note: REDACTED } },
    });
  });

  it('without the option, nothing about writing changes', async () => {
    const handler = createConfigApplyHandler(descriptor());
    const { status } = await handler({ patch: { api: { apiKey: REDACTED } } });
    expect(status).toBe(200);
    expect(JSON.parse(onDisk())).toMatchObject({ api: { apiKey: REDACTED } });
  });

  it('redacts a consumer secret whose $secrets the schema strips (review N1)', async () => {
    const stripping = (onConfigApply?: () => Promise<void>) =>
      makeTestDescriptor({
        configSchema: z.object({
          port: z.number(),
          consumers: z.record(z.string(), z.object({ key: z.string() })),
        }),
        initTemplate: () => ({ port: 1934 }),
        startCommand: (cp: string) => ['node', 'index.js', '-c', cp],
        onConfigApply,
      });
    const failing = () => Promise.reject(new Error('reload failed'));
    for (const onConfigApply of [undefined, failing])
      for (const redactOption of [undefined, { paths: [] }]) {
        const handler = createConfigApplyHandler(
          stripping(onConfigApply),
          undefined,
          redactOption ? { redact: redactOption } : {},
        );
        const { status, body } = await handler(
          { patch: { port: 1935 } },
          { error: () => undefined },
        );
        expect(status).toBe(200);
        expect(body).toMatchObject({
          config: { consumers: { c: { key: REDACTED } } },
        });
        expect(JSON.stringify(body)).not.toContain('k-consumer');
      }
  });

  it('rejects an invalid option at creation', () => {
    expect(() =>
      createConfigApplyHandler(descriptor(), undefined, {
        redact: { paths: [], marker: '' },
      }),
    ).toThrow(TypeError);
  });
});
