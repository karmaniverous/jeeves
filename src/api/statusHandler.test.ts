import { afterEach, describe, expect, it, vi } from 'vitest';

import { createStatusHandler } from './statusHandler';

describe('createStatusHandler', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it(
    'getHealth throws: degraded with a caller-facing error; the error is logged (spec 5d.3)',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'A health check that throws is reported as healthy, or without a log line.',
      },
    },
    async () => {
      vi.useFakeTimers();
      const error = new Error('Qdrant unreachable at 10.0.0.5:6333');
      const handler = createStatusHandler({
        name: 'watcher',
        version: '0.11.1',
        getHealth: () => Promise.reject(error),
      });
      const logger = { error: vi.fn() };

      const result = await handler(logger);

      expect(result).toEqual({
        status: 200,
        body: {
          name: 'watcher',
          version: '0.11.1',
          uptime: 0,
          status: 'degraded',
          health: { error: 'The health check failed.' },
        },
      });
      expect(JSON.stringify(result.body)).not.toMatch(/Qdrant|10\.0\.0\.5/);
      expect(logger.error.mock.calls).toEqual([
        [{ err: error }, 'Status: the watcher health check failed'],
      ]);
    },
  );
});
