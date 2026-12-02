/**
 * The config query handler's `redact` option (spec 5.9): the whole config
 * redacted before the JSONPath, consumer `$secrets` without the option,
 * byte-identical answers when there is nothing to redact.
 */
import { describe, expect, it } from 'vitest';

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
