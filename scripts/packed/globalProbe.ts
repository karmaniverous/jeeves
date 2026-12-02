/**
 * Probe run in the consumer project against a globally installed copy of
 * the package (`JEEVES_ROOT` is its directory).
 *
 * @remarks
 * Proves the copy can resolve neither Fastify nor
 * `fastify-type-provider-zod`, imports `/catalog` and `/fastify` by path,
 * takes Zod and Fastify from the consumer (a separate copy of each, as a
 * service has), and exercises request validation of a schema built with the
 * consumer's Zod (Decisions 88, 89).
 *
 * @module
 */

import { importPath } from './packageInfo.js';

/** The probe, as ESM source for `node --input-type=module -e`. */
export const GLOBAL_PROBE = [
  `import { createRequire } from 'node:module';`,
  `import { join } from 'node:path';`,
  `import { pathToFileURL } from 'node:url';`,
  `const ROOT = process.env.JEEVES_ROOT;`,
  `const load = (p) => import(pathToFileURL(join(ROOT, p)).href);`,
  `const ours = createRequire(join(process.cwd(), 'package.json')).resolve('zod');`,
  `const theirs = createRequire(join(ROOT, 'package.json')).resolve('zod');`,
  `if (ours === theirs) throw new Error('one Zod copy: ' + ours);`,
  `for (const p of ['fastify', 'fastify-type-provider-zod']) { let found = false; try { createRequire(join(ROOT, 'package.json')).resolve(p); found = true; } catch {} if (found) throw new Error('global copy resolves ' + p); }`,
  `const { z } = await import('zod');`,
  `const { default: Fastify } = await import('fastify');`,
  `const { defineCatalog, standardEntries } = await load('${importPath('./catalog')}');`,
  `const { registerCatalogRoutes } = await load('${importPath('./fastify')}');`,
  `const entries = standardEntries('probe', { auth: { config: 'none' } });`,
  `const echo = { name: 'echo', method: 'POST', path: '/echo', description: 'Echo.', body: z.object({ n: z.number() }), response: z.object({ n: z.number() }), auth: 'none', kind: 'write' };`,
  `const catalog = defineCatalog([...entries.filter((e) => e.name === 'status' || e.name === 'configApply'), echo]);`,
  `const app = Fastify();`,
  `await registerCatalogRoutes(app, catalog, { status: () => Promise.resolve({ status: 200, body: { name: 'probe', version: '1', uptime: 0, status: 'healthy', health: {} } }), configApply: () => Promise.resolve({ status: 200, body: { applied: true, config: {} } }), echo: ({ body }) => Promise.resolve({ status: 200, body }) });`,
  `const ok = await app.inject('/status');`,
  `if (ok.statusCode !== 200 || ok.json().name !== 'probe') throw new Error('route failed: ' + ok.body);`,
  `const bad = await app.inject({ method: 'POST', url: '/config/apply', payload: { patch: 1 } });`,
  `if (bad.statusCode !== 400 || bad.body !== JSON.stringify({ statusCode: 400, code: 'FST_ERR_VALIDATION', error: 'Bad Request', message: 'body/patch Invalid input: expected record, received number' })) throw new Error('validation failed: ' + bad.body);`,
  `const echoed = await app.inject({ method: 'POST', url: '/echo', payload: { n: 1 } });`,
  `if (echoed.statusCode !== 200 || echoed.json().n !== 1) throw new Error('echo failed: ' + echoed.body);`,
  `const refused = await app.inject({ method: 'POST', url: '/echo', payload: { n: 'x' } });`,
  `if (refused.statusCode !== 400 || refused.body !== JSON.stringify({ statusCode: 400, code: 'FST_ERR_VALIDATION', error: 'Bad Request', message: 'body/n Invalid input: expected number, received string' })) throw new Error('echo validation failed: ' + refused.body);`,
  `await app.close();`,
].join('\n');
