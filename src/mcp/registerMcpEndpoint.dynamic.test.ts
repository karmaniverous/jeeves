/**
 * Function-valued `instructions` and `skill.text` on `/mcp` (spec 5.5):
 * resolved only when a response carries them, fresh on every request with
 * no restart, served without them when the function throws; and one recipe
 * giving identical text through the skill resource, a route and a build.
 */
import { join } from 'node:path';

import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { defineCatalog } from '../catalog/defineCatalog.js';
import {
  composeContent,
  resetComposeContent,
} from '../compose/composeContent.js';
import {
  createFixture,
  type Fixture,
  recordingLogger,
} from '../compose/testFixtures.js';
import { fileSource, packageSource } from '../content/sources.js';
import { registerCatalogRoutes } from '../fastify/registerCatalogRoutes.js';
import {
  type McpEndpointOptions,
  registerMcpEndpoint,
} from './registerMcpEndpoint.js';
import {
  INITIALIZE,
  mcpClient,
  messageOf,
  resultOf,
  rpcTo,
} from './testing/index.js';

const CATALOG = defineCatalog([
  {
    name: 'guide',
    method: 'GET',
    path: '/guide',
    description: 'The guide.',
    contentType: 'text/markdown',
    response: z.string(),
    auth: 'none',
    kind: 'read',
  },
]);
const URI = 'skill://acme/SKILL.md';

let app: FastifyInstance;
let errors: string[];

afterEach(async () => {
  await app.close();
});

/** An app with `/mcp`; `guide` answers with `guide()`. */
async function build(
  options: Partial<McpEndpointOptions<typeof CATALOG>>,
  guide: () => Promise<string> = () => Promise.resolve(''),
): Promise<void> {
  errors = [];
  app = Fastify({ logger: false });
  vi.spyOn(app.log, 'error').mockImplementation(
    (_ctx: unknown, msg?: string) => {
      errors.push(String(msg));
    },
  );
  await registerCatalogRoutes(app, CATALOG, {
    guide: async () => ({ status: 200, body: await guide() }),
  });
  registerMcpEndpoint(app, {
    name: 'acme',
    version: '1.0.0',
    catalog: CATALOG,
    prefix: 'acme',
    tools: { guide: true },
    authenticate: () => undefined,
    ...options,
  });
  await app.ready();
}

const initialize = async () =>
  resultOf(await rpcTo(app, 'initialize', INITIALIZE)).instructions;
const readSkill = async () =>
  resultOf(await rpcTo(app, 'resources/read', { uri: URI })).contents;

describe('function-valued instructions', () => {
  it('resolves only for initialize, fresh each time, with no restart', async () => {
    let text = 'First.';
    const instructions = vi.fn(() => Promise.resolve(text));
    await build({ instructions });

    await rpcTo(app, 'tools/list');
    await rpcTo(app, 'tools/call', { name: 'acme_guide', arguments: {} });
    expect(instructions).not.toHaveBeenCalled();

    expect(await initialize()).toBe('First.');
    text = 'Second.';
    expect(await initialize()).toBe('Second.');
    expect(instructions).toHaveBeenCalledTimes(2);
  });

  it('serves a 2026-07-28 client through server/discover', async () => {
    await build({ instructions: () => 'Modern.' });
    const { mcp, transport } = await mcpClient(app, { modern: true });
    expect(transport.protocolVersion).toBe('2026-07-28');
    expect(mcp.getInstructions()).toBe('Modern.');
    await mcp.close();
  });

  it('logs a throwing function and serves initialize without instructions', async () => {
    await build({
      instructions: () => Promise.reject(new Error('part missing')),
    });
    const res = await rpcTo(app, 'initialize', INITIALIZE);
    expect(res.statusCode).toBe(200);
    expect(resultOf(res)).toHaveProperty('serverInfo');
    expect(resultOf(res)).not.toHaveProperty('instructions');
    expect(errors).toEqual(['MCP instructions failed; served without them']);
  });

  it('omits empty instructions, from a string or a function', async () => {
    await build({ instructions: () => '' });
    expect(await initialize()).toBeUndefined();
    await app.close();
    await build({ instructions: '' });
    expect(await initialize()).toBeUndefined();
  });
});

describe('function-valued skill text', () => {
  it('resolves on each read, not on list, with no restart', async () => {
    let text = '# One\n';
    const read = vi.fn(() => text);
    await build({ skill: { uri: URI, name: 'acme', text: read } });

    const listed = resultOf(await rpcTo(app, 'resources/list'));
    expect(listed.resources).toMatchObject([{ uri: URI, name: 'acme' }]);
    expect(read).not.toHaveBeenCalled();

    expect(await readSkill()).toEqual([
      { uri: URI, mimeType: 'text/markdown', text: '# One\n' },
    ]);
    text = '# Two\n';
    expect(await readSkill()).toMatchObject([{ text: '# Two\n' }]);
  });

  it('logs a throwing function and answers the read with resource not found', async () => {
    await build({
      skill: {
        uri: URI,
        name: 'acme',
        text: () => {
          throw new Error('part missing');
        },
      },
    });
    const res = await rpcTo(app, 'resources/read', { uri: URI });
    expect(res.statusCode).toBe(200);
    // The SDK's own answer for a resource it doesn't have.
    const unknown = await rpcTo(app, 'resources/read', { uri: 'skill://x' });
    expect(messageOf(res).error?.code).toBe(messageOf(unknown).error?.code);
    expect(messageOf(res).error?.message).toContain(URI);
    expect(errors).toEqual(['MCP skill text failed; served without it']);
  });
});

describe('one recipe, three deliveries (spec 5.5)', () => {
  let fx: Fixture;

  beforeEach(() => {
    fx = createFixture();
    resetComposeContent({
      env: { JEEVES_GLOBAL_ROOT: join(fx.root, 'global') },
      execPath: join(fx.root, 'global', 'bin', 'node.exe'),
      platform: 'win32',
      npmRootGlobal: () => Promise.resolve(join(fx.root, 'global')),
    });
    fx.write(
      'app/node_modules/@fixture/guide/package.json',
      JSON.stringify({
        name: '@fixture/guide',
        jeeves: { content: { guide: 'content/guide.md' } },
      }),
    );
    fx.write('app/node_modules/@fixture/guide/content/guide.md', 'Guide.\n');
  });

  afterEach(() => {
    resetComposeContent();
    fx.remove();
  });

  it('gives identical text through the skill resource, a route and a build, and follows an edit', async () => {
    const recipe = [
      '# Acme',
      packageSource('@fixture/guide', 'guide'),
      fileSource('content/local.md'),
    ];
    const logger = recordingLogger();
    const runtime = () =>
      composeContent(recipe, { context: 'runtime', from: fx.from, logger });
    await build(
      {
        instructions: runtime,
        skill: { uri: URI, name: 'acme', text: runtime },
      },
      runtime,
    );
    const guide = async () =>
      (
        resultOf(
          await rpcTo(app, 'tools/call', { name: 'acme_guide', arguments: {} }),
        ).content as { text: string }[]
      )[0].text;
    // A text/markdown tool result is raw: no decoding (spec 5.16, Q22).
    const route = guide;

    const built = await composeContent(recipe, {
      context: 'build',
      from: fx.from,
      logger,
    });
    expect(built).toBe('# Acme\n\nGuide.\n\nLocal part.\n');
    expect(await readSkill()).toEqual([
      { uri: URI, mimeType: 'text/markdown', text: built },
    ]);
    expect(await route()).toBe(built);
    expect(await initialize()).toBe(built);

    fx.write('app/content/local.md', 'Local part, edited.\n');
    const edited = '# Acme\n\nGuide.\n\nLocal part, edited.\n';
    expect(await readSkill()).toMatchObject([{ text: edited }]);
    expect(await route()).toBe(edited);
    expect(await initialize()).toBe(edited);
    expect(logger.warns).toEqual([]);
  });
});
