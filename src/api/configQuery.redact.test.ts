/**
 * The config query handler's `redact` option (spec 5.9): the whole config
 * redacted before the JSONPath, and consumer `$secrets` without the option.
 */
import { describe, expect, it } from 'vitest';

import { createConfigQueryHandler } from './configQuery';
import { REDACTED } from './redactConfig';

const config = {
  port: 1934,
  keys: { alice: { key: 'k-alice' } },
  consumers: { c: { $secrets: ['key'], key: 'k-consumer', label: 'x' } },
};
const redact = { paths: ['keys.*.key'] };

describe('createConfigQueryHandler redaction', () => {
  it(
    'redacts the whole response with the option',
    {
      meta: {
        harm: 'secrets',
        catches:
          'GET /config returns the keys that the service lists as secret.',
      },
    },
    async () => {
      const handler = createConfigQueryHandler(() => config, { redact });
      const { status, body } = await handler({});
      expect(status).toBe(200);
      expect(body).toEqual({
        port: 1934,
        keys: { alice: { key: REDACTED } },
        consumers: { c: { $secrets: ['key'], key: REDACTED, label: 'x' } },
      });
    },
  );

  it(
    'redacts before the JSONPath runs',
    {
      meta: {
        harm: 'secrets',
        catches:
          'A JSONPath query runs on the unredacted config, so it returns a key that the full reply hides.',
      },
    },
    async () => {
      const handler = createConfigQueryHandler(() => config, { redact });
      expect((await handler({ path: '$..key' })).body).toEqual({
        result: [REDACTED, REDACTED],
        count: 2,
      });
    },
  );

  it(
    'without the option redacts only consumer $secrets',
    {
      meta: {
        harm: 'secrets',
        catches: "A service that sets no redaction shows its consumers' keys.",
      },
    },
    async () => {
      const handler = createConfigQueryHandler(() => config);
      const body = (await handler({})).body as typeof config;
      expect(body.keys.alice.key).toBe('k-alice');
      expect(body.consumers.c.key).toBe(REDACTED);
    },
  );
});
