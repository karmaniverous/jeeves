import Fastify from 'fastify';
import { describe, expect, it, vi } from 'vitest';

import { SERVER_ERROR_MESSAGE } from '../api/errorBody.js';
import { registerErrorHandlers } from './errorHandler.js';

describe('registerErrorHandlers', () => {
  it(
    'masks an error of a plain route and logs it',
    {
      meta: {
        harm: 'secrets',
        catches:
          'An unexpected error of any route sends its message, which can hold paths and keys, to the caller.',
      },
    },
    async () => {
      const logger = { warn: vi.fn(), error: vi.fn() };
      const app = Fastify({ logger: false });
      registerErrorHandlers(app, { logger });
      app.get('/boom', () => {
        throw new Error('secret detail');
      });
      const res = await app.inject('/boom');
      expect(res.statusCode).toBe(500);
      expect(res.json()).toEqual({
        statusCode: 500,
        error: 'Internal Server Error',
        message: SERVER_ERROR_MESSAGE,
      });
      expect(logger.error).toHaveBeenCalledExactlyOnceWith(
        { err: expect.any(Error) as unknown },
        'Error reply masked',
      );
      await app.close();
    },
  );
});
