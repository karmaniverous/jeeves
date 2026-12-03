/**
 * Test helper: a local HTTP server standing in for a component service
 * (`/status`, `/config`, `/config/apply`), recording each request, able to
 * refuse with a status, plus captured console output, for the service CLI's
 * tests (spec 5.11, 5.16).
 *
 * @module
 */

import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { vi } from 'vitest';

import { errorBody } from '../api/errorBody.js';

/** The `/status` reply. */
export const STATUS = {
  name: 'watcher',
  version: '1.0.0',
  uptime: 1,
  status: 'healthy',
  health: {},
};

/** One request as the server saw it. */
export interface Seen {
  method: string;
  url: string;
  headers: IncomingHttpHeaders;
  body: string;
}

/** A running stand-in service and the CLI's captured output. */
export interface ServiceCliServer {
  server: Server;
  port: string;
  seen: Seen[];
  /** Console lines (`log` and `error`), in order. */
  out: string[];
  /** When set, every request is refused with this status and message. */
  refuse?: { status: number; message: string };
  close: () => Promise<void>;
}

/**
 * Start the stand-in service and capture `console.log`/`console.error`.
 *
 * @returns The running server.
 */
export async function startServiceCliServer(): Promise<ServiceCliServer> {
  const state = { seen: [], out: [] } as unknown as ServiceCliServer;
  state.server = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk: Buffer) => (body += chunk.toString()));
    req.on('end', () => {
      state.seen.push({
        method: req.method ?? '',
        url: req.url ?? '',
        headers: req.headers,
        body,
      });
      res.setHeader('content-type', 'application/json');
      const { refuse } = state;
      if (refuse) {
        res.statusCode = refuse.status;
        res.end(
          JSON.stringify(errorBody(refuse.status, refuse.message, 'ACME_NO')),
        );
        return;
      }
      const reply = req.url?.startsWith('/status')
        ? STATUS
        : req.url?.startsWith('/config/apply')
          ? { applied: true, config: { a: 1 } }
          : { result: [1], count: 1 };
      res.end(JSON.stringify(reply));
    });
  });
  await new Promise<void>((done) => state.server.listen(0, '127.0.0.1', done));
  state.port = String((state.server.address() as AddressInfo).port);
  const record = (...args: unknown[]) => {
    state.out.push(args.map(String).join(' '));
  };
  vi.spyOn(console, 'log').mockImplementation(record);
  vi.spyOn(console, 'error').mockImplementation(record);
  state.close = async () => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    process.exitCode = undefined;
    await new Promise((done) => state.server.close(done));
  };
  return state;
}
