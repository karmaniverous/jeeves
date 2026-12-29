/**
 * What the service CLI prints and returns when a service refuses its key,
 * against a real local server (spec 5.11, 5.16).
 */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { errorBody } from '../../api/errorBody.js';
import { defineCatalog } from '../../catalog/defineCatalog.js';
import { standardEntries } from '../../catalog/standardEntries.js';
import { makeTestDescriptor } from '../../test/makeTestDescriptor.js';
import { createServiceCli } from './createServiceCli.js';

const KEY = 'sk-test-0123456789';

/** A service that refuses every request, repeating the key. */
let server: Server;
/** Console lines (`log` and `error`), in order. */
let out: string[];

beforeEach(async () => {
  server = createServer((_req, res) => {
    res.writeHead(401, { 'content-type': 'application/json' });
    res.end(JSON.stringify(errorBody(401, `Key ${KEY} refused`, 'ACME_NO')));
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  out = [];
  for (const method of ['log', 'error'] as const)
    vi.spyOn(console, method).mockImplementation((line: unknown) => {
      out.push(String(line));
    });
});

afterEach(async () => {
  vi.restoreAllMocks();
  process.exitCode = undefined;
  await new Promise((done) => server.close(done));
});

describe('a refused key', () => {
  it(
    'exits 1, the key in neither the error nor the hint',
    {
      meta: {
        harm: 'secrets',
        catches:
          'A refused config command, or the hint that a component adds to it, prints the key.',
      },
    },
    async () => {
      const program = createServiceCli(makeTestDescriptor(), {
        catalog: defineCatalog(
          standardEntries('watcher', {
            auth: { config: { schemes: [{ in: 'bearer' }] } },
          }),
        ),
        apiKey: {
          flags: '--key <key>',
          hint: (status) => `Hint ${String(status)} for ${KEY}`,
        },
      });
      const { port } = server.address() as AddressInfo;
      await program.parseAsync(['config', '-p', String(port), '--key', KEY], {
        from: 'user',
      });
      expect(process.exitCode).toBe(1);
      expect(out).toEqual([
        'Config query failed: HTTP 401 ACME_NO: Key <redacted> refused',
        'Hint 401 for <redacted>',
      ]);
    },
  );
});
