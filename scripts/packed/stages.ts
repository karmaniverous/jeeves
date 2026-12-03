/**
 * The packed-consumer check's import stages: for each, the entry points it
 * proves, the optional peers (and dev packages) it installs first, a
 * runtime probe and a type probe.
 *
 * @module
 */

import { pkg } from './packageInfo.js';

/** One stage: the entry points it proves. */
export interface Stage {
  label: string;
  entries: string[];
  /** Optional peers installed (at their `peerDependencies` range) before the stage. */
  peers?: string[];
  /** Packages installed at this repo's `devDependencies` range (type probes only). */
  devPackages?: string[];
  /** Extra ESM code run after the imports, proving the entry point works. */
  probe?: string;
  /**
   * TypeScript type-checked with this and every earlier stage's imports,
   * proving values from one entry point type-check in another's API (a
   * `Catalog` declared once, not once per entry point's declarations).
   */
  typeProbe?: string;
}

/** A one-entry catalog every type probe passes across entry points. */
export const PROBE_CATALOG = [
  `import { defineCatalog as probeDefine } from '${pkg.name}/catalog';`,
  `import { z as probeZ } from 'zod';`,
  `export const probeCatalog = probeDefine([{ name: 'ping', method: 'GET', path: '/ping', description: 'Ping.', response: probeZ.object({ ok: probeZ.boolean() }), auth: 'none', kind: 'read' }]);`,
].join('\n');

const rootAndCatalog: Stage = {
  label: 'root and catalog',
  entries: ['', '/catalog'],
  probe: [
    `const { createCatalogClient, defineCatalog } = await import('${pkg.name}/catalog');`,
    `const { z } = await import('zod');`,
    `const catalog = defineCatalog([{ name: 'ping', method: 'GET', path: '/ping/:id', description: 'Ping.', params: z.object({ id: z.string() }), response: z.object({ ok: z.boolean() }), auth: 'none', kind: 'read' }]);`,
    `let url = '';`,
    `const fetch = (u) => { url = String(u); return Promise.resolve(new Response(JSON.stringify({ ok: true, extra: 1 }), { status: 200, headers: { 'content-type': 'application/json' } })); };`,
    `const res = await createCatalogClient(catalog, { baseUrl: 'http://svc', fetch }).ping({ id: 'x' });`,
    `if (url !== 'http://svc/ping/x' || JSON.stringify(res) !== '{"ok":true}') throw new Error('client failed: ' + url + ' ' + JSON.stringify(res));`,
    // Config redaction (spec 5.9), applied before the JSONPath.
    `const { createConfigQueryHandler, redactConfig, REDACTED } = await import('${pkg.name}');`,
    `const secret = { keys: { a: { key: 'k' } }, consumers: { c: { $secrets: ['s'], s: 'v' } } };`,
    `if (JSON.stringify(redactConfig(secret, { paths: ['keys.*.key'] })) !== JSON.stringify({ keys: { a: { key: REDACTED } }, consumers: { c: { $secrets: ['s'], s: REDACTED } } })) throw new Error('redactConfig failed');`,
    `const queried = await createConfigQueryHandler(() => secret, { redact: { paths: ['keys.*.key'] } })({ path: '$..key' });`,
    `if (JSON.stringify(queried.body) !== JSON.stringify({ result: [REDACTED], count: 1 })) throw new Error('config query redaction failed: ' + JSON.stringify(queried.body));`,
    // Consumer config (spec 5.8): the parent's consumer area keeps $secrets.
    `const { consumersSchema } = await import('${pkg.name}');`,
    `const parsedConsumers = consumersSchema.parse({ c: { $secrets: ['s'], s: 'v', n: 1 } });`,
    `if (JSON.stringify(parsedConsumers) !== JSON.stringify({ c: { $secrets: ['s'], s: 'v', n: 1 } })) throw new Error('consumersSchema failed: ' + JSON.stringify(parsedConsumers));`,
  ].join('\n'),
  typeProbe: [
    `import { createPluginToolset, createServiceCli, type RedactConfigOptions, type ServiceCliOptions } from '${pkg.name}';`,
    `export const probeTools = (descriptor: Parameters<typeof createPluginToolset>[0]) => createPluginToolset(descriptor, { apiUrl: 'http://127.0.0.1:1', catalog: probeCatalog, tools: { ping: true } });`,
    `const probeCliOptions: ServiceCliOptions = { catalog: probeCatalog, apiKey: { flags: '--key <key>', envVar: 'PROBE_KEY', resolve: (opts) => (typeof opts.config === 'string' ? opts.config : undefined), hint: (status) => (status === 401 ? 'Check the key.' : undefined) } };`,
    `export const probeCli = (descriptor: Parameters<typeof createServiceCli>[0]) => createServiceCli(descriptor, probeCliOptions);`,
    `export const probeRedact: RedactConfigOptions = { paths: ['keys.*.key'], marker: '***' };`,
    `import { consumersSchema, type ConsumerConfigs } from '${pkg.name}';`,
    `export const probeConsumers: ConsumerConfigs = consumersSchema.parse({ c: { $secrets: ['s'] } });`,
  ].join('\n'),
};

/**
 * `/content` (root re-exports included), the root's `composeContent` and
 * `/build`: no peers. `composeContent` reads the installed jeeves' platform
 * part through its `jeeves.content` map and by path, and `./package.json`
 * resolves (spec 5.5). The type probe assigns `markdownPlugin()` to
 * Rollup's `Plugin` (spec 5.1) and types a recipe.
 */
const contentAndBuild: Stage = {
  label: 'content and build',
  entries: ['/content', '/build'],
  devPackages: ['rollup'],
  probe: [
    `const { composeMarkdown, renderSkill, platformContent } = await import('${pkg.name}/content');`,
    `const root = await import('${pkg.name}');`,
    `if (root.composeMarkdown !== composeMarkdown || root.platformContent !== platformContent) throw new Error('root does not re-export /content');`,
    `if (composeMarkdown(['a\\r\\n\\n', '', 'b']) !== 'a\\n\\nb\\n') throw new Error('composeMarkdown failed');`,
    `if (!renderSkill({ name: 'probe', description: 'Probe.', body: 'Body' }).startsWith('---\\nname: probe\\n')) throw new Error('renderSkill failed');`,
    `if (!platformContent.destructiveConfirmation.endsWith('\\n')) throw new Error('platformContent failed');`,
    `const { markdownPlugin } = await import('${pkg.name}/build');`,
    `const { mkdtempSync, writeFileSync } = await import('node:fs');`,
    `const { join } = await import('node:path');`,
    `const { tmpdir } = await import('node:os');`,
    `const text = '# T \`x\` \${y} \\\\ \\r\\nend\\n';`,
    `const file = join(mkdtempSync(join(tmpdir(), 'md-')), 'x.md');`,
    `writeFileSync(file, '\\uFEFF' + text);`,
    `const out = markdownPlugin().transform('', file);`,
    `const mod = await import('data:text/javascript;base64,' + Buffer.from(out.code).toString('base64'));`,
    `if (mod.default !== text) throw new Error('markdownPlugin failed: ' + JSON.stringify(mod.default));`,
    `if (markdownPlugin().transform('', file + '?raw') !== null) throw new Error('markdownPlugin took a queried id');`,
    // composeContent reads the installed jeeves' own part (spec 5.5, 5.6).
    `const { composeContent, packageSource: pkgSource } = root;`,
    `const expected = composeMarkdown([platformContent.destructiveConfirmation]);`,
    `for (const ref of ['destructiveConfirmation', '${pkg.jeeves.content.destructiveConfirmation}']) {`,
    `  const built = await composeContent([pkgSource('${pkg.name}', ref)], { context: 'build', from: process.cwd() });`,
    `  if (built !== expected) throw new Error('composeContent (' + ref + ') failed: ' + JSON.stringify(built));`,
    `}`,
    `if (!import.meta.resolve('${pkg.name}/package.json').endsWith('/package.json')) throw new Error('./package.json is not exported');`,
  ].join('\n'),
  typeProbe: [
    `import { markdownPlugin } from '${pkg.name}/build';`,
    `import { renderSkill, type JsonValue } from '${pkg.name}/content';`,
    `import type { Plugin as RollupPlugin } from 'rollup';`,
    `export const probePlugin: RollupPlugin = markdownPlugin();`,
    `const probeMeta: JsonValue = { a: [1, 'b', null] };`,
    `export const probeSkill: string = renderSkill({ name: 'p', description: 'P.', body: '', frontmatter: { metadata: probeMeta } });`,
    `import { composeContent, type ComposeContentOptions } from '${pkg.name}';`,
    `import { fileSource, packageSource, type ContentRecipe } from '${pkg.name}/content';`,
    `const probeRecipe: ContentRecipe = ['# Static', fileSource('content/a.md', { select: { heading: 'A' } }), packageSource('x', 'y', { onMissing: 'fallback', fallback: '' })];`,
    `const probeOptions: ComposeContentOptions = { context: 'runtime', from: 'file:///app/index.js', globalRoot: '/g', logger: console };`,
    `export const probeComposed: Promise<string> = composeContent(probeRecipe, probeOptions);`,
  ].join('\n'),
};

const openapi: Stage = {
  label: 'openapi',
  entries: ['/openapi'],
  peers: ['zod-openapi'],
  typeProbe: [
    `import { buildOpenApiDocument } from '${pkg.name}/openapi';`,
    `export const probeDoc = buildOpenApiDocument(probeCatalog, { title: 'probe', version: '1.0.0' });`,
  ].join('\n'),
  probe: [
    `const { defineCatalog, standardEntries } = await import('${pkg.name}/catalog');`,
    `const { buildOpenApiDocument } = await import('${pkg.name}/openapi');`,
    `const { z } = await import('zod');`,
    `const echo = { name: 'echo', method: 'POST', path: '/echo', description: 'Echo.', body: z.object({ n: z.number() }), response: z.object({ n: z.number() }), auth: 'none', kind: 'write' };`,
    `const doc = buildOpenApiDocument(defineCatalog([...standardEntries('probe', { auth: { config: 'none' } }), echo]), { title: 'probe', version: '1.0.0' });`,
    `if (!doc.paths['/config/apply'].post) throw new Error('no operation');`,
    `const echoN = doc.paths['/echo'].post?.requestBody?.content?.['application/json']?.schema?.properties?.n;`,
    `if (echoN?.type !== 'number') throw new Error('echo body missing from the document: ' + JSON.stringify(echoN));`,
  ].join('\n'),
};

const fastify: Stage = {
  label: 'fastify',
  entries: ['/fastify'],
  peers: ['fastify'],
  typeProbe: [
    `import { registerCatalogRoutes } from '${pkg.name}/fastify';`,
    `import type { FastifyInstance } from 'fastify';`,
    `export const probeRoutes = (app: FastifyInstance) => registerCatalogRoutes(app, probeCatalog, { ping: () => Promise.resolve({ status: 200, body: { ok: true } }) });`,
  ].join('\n'),
  probe: [
    `const { default: Fastify } = await import('fastify');`,
    `const { defineCatalog, standardEntries } = await import('${pkg.name}/catalog');`,
    `const { registerCatalogRoutes } = await import('${pkg.name}/fastify');`,
    `const app = Fastify();`,
    `const [status] = standardEntries('probe', { auth: { config: 'none' } });`,
    `await registerCatalogRoutes(app, defineCatalog([status]), { status: () => Promise.resolve({ status: 200, body: { name: 'probe', version: '1', uptime: 0, status: 'healthy', health: {} } }) });`,
    `const res = await app.inject('/status');`,
    `if (res.statusCode !== 200 || res.json().name !== 'probe') throw new Error('route failed: ' + res.body);`,
    `await app.close();`,
  ].join('\n'),
};

const mcp: Stage = {
  label: 'mcp',
  entries: ['/mcp'],
  peers: ['@modelcontextprotocol/server'],
  typeProbe: [
    `import { type McpText, registerMcpEndpoint } from '${pkg.name}/mcp';`,
    `const probeText: McpText = () => Promise.resolve('Rules.');`,
    `export const probeMcp = (app: FastifyInstance) => registerMcpEndpoint(app, { name: 'probe', version: '1.0.0', catalog: probeCatalog, prefix: 'probe', tools: { ping: true }, authenticate: () => undefined, credentialHeaders: [], instructions: probeText, skill: { uri: 'skill://probe/SKILL.md', name: 'probe', text: () => '# Probe' } });`,
  ].join('\n'),
  probe: [
    `const { default: Fastify } = await import('fastify');`,
    `const { defineCatalog } = await import('${pkg.name}/catalog');`,
    `const { registerCatalogRoutes } = await import('${pkg.name}/fastify');`,
    `const { registerMcpEndpoint } = await import('${pkg.name}/mcp');`,
    `const { z } = await import('zod');`,
    `const catalog = defineCatalog([{ name: 'ping', method: 'GET', path: '/ping', description: 'Ping.', response: z.object({ ok: z.boolean() }), auth: 'none', kind: 'read' }, { name: 'image', method: 'GET', path: '/image', description: 'Image.', contentType: 'image/*', response: z.instanceof(Uint8Array), auth: 'none', kind: 'read' }, { name: 'upload', method: 'PUT', path: '/upload', description: 'Upload.', requestContentType: 'application/octet-stream', bodyLimit: 64, response: z.object({ size: z.number() }), auth: 'none', kind: 'write' }]);`,
    `const app = Fastify();`,
    `await registerCatalogRoutes(app, catalog, { ping: () => Promise.resolve({ status: 200, body: { ok: true } }), image: () => Promise.resolve({ status: 200, body: new Uint8Array([137, 80, 78, 71]), headers: { 'content-type': 'image/png' } }), upload: ({ body }) => Promise.resolve({ status: 200, body: { size: body.length } }) });`,
    `let rules = 'Rules one.';`,
    `registerMcpEndpoint(app, { name: 'probe', version: '1.0.0', catalog, prefix: 'probe', tools: { ping: true, image: true }, authenticate: () => undefined, instructions: () => rules });`,
    `const rpc = (method, params) => app.inject({ method: 'POST', url: '/mcp', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, payload: { jsonrpc: '2.0', id: 1, method, params } });`,
    `const call = (name) => rpc('tools/call', { name, arguments: {} });`,
    `const resultOf = (res) => { const data = res.statusCode === 200 ? /^data: (.*)$/m.exec(res.body) : null; if (!data) throw new Error('mcp call failed: ' + res.statusCode + ' ' + res.body); return JSON.parse(data[1]).result; };`,
    `if (JSON.parse(resultOf(await call('probe_ping')).content[0].text).ok !== true) throw new Error('mcp ping failed');`,
    // Function-valued instructions, resolved per initialize (spec 5.5).
    `const init = () => rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'probe', version: '0' } });`,
    `if (resultOf(await init()).instructions !== 'Rules one.') throw new Error('mcp instructions failed');`,
    `rules = 'Rules two.';`,
    `if (resultOf(await init()).instructions !== 'Rules two.') throw new Error('mcp dynamic instructions failed');`,
    `const img = resultOf(await call('probe_image')).content[0];`,
    `if (img.type !== 'image' || img.mimeType !== 'image/png' || img.data !== 'iVBORw==') throw new Error('mcp image failed: ' + JSON.stringify(img));`,
    `const up = await app.inject({ method: 'PUT', url: '/upload', headers: { 'content-type': 'application/octet-stream' }, payload: Buffer.from([1, 2, 3]) });`,
    `if (up.statusCode !== 200 || up.json().size !== 3) throw new Error('binary upload failed: ' + up.statusCode + ' ' + up.body);`,
    `await app.close();`,
  ].join('\n'),
};

/**
 * `/mcp/testing` (spec 5.16, Q25a) with its optional peer, testing an
 * endpoint both ways: raw JSON-RPC and a real MCP client. A `text/markdown`
 * tool result arrives raw, identical to the route's body (Q22).
 */
const mcpTesting: Stage = {
  label: 'mcp testing',
  entries: ['/mcp/testing'],
  peers: ['@modelcontextprotocol/client'],
  typeProbe: [
    `import { INITIALIZE, mcpClient, resultOf, rpcTo, textOf } from '${pkg.name}/mcp/testing';`,
    `export const probeInit = (app: FastifyInstance): Promise<Record<string, unknown>> => rpcTo(app, 'initialize', INITIALIZE).then(resultOf);`,
    `export const probeCall = async (app: FastifyInstance): Promise<string> => { const { mcp } = await mcpClient(app, { headers: { authorization: 'Bearer k' }, path: '/mcp' }); return textOf(await mcp.callTool({ name: 'probe_ping', arguments: {} })); };`,
  ].join('\n'),
  probe: [
    `const { default: Fastify } = await import('fastify');`,
    `const { defineCatalog } = await import('${pkg.name}/catalog');`,
    `const { registerCatalogRoutes } = await import('${pkg.name}/fastify');`,
    `const { registerMcpEndpoint } = await import('${pkg.name}/mcp');`,
    `const { INITIALIZE, mcpClient, messageOf, resultOf, rpcTo, textOf } = await import('${pkg.name}/mcp/testing');`,
    `const { z } = await import('zod');`,
    `const guideText = '# Guide\\n\\nSays "hi".\\n';`,
    `const catalog = defineCatalog([{ name: 'guide', method: 'GET', path: '/guide', description: 'Guide.', contentType: 'text/markdown', response: z.string(), auth: 'none', kind: 'read' }]);`,
    `const app = Fastify();`,
    `await registerCatalogRoutes(app, catalog, { guide: () => Promise.resolve({ status: 200, body: guideText }) });`,
    `registerMcpEndpoint(app, { name: 'probe', version: '1.0.0', catalog, prefix: 'probe', tools: { guide: true }, authenticate: () => undefined, instructions: 'Rules.' });`,
    `if (resultOf(await rpcTo(app, 'initialize', INITIALIZE)).instructions !== 'Rules.') throw new Error('rpcTo/resultOf failed');`,
    `if (messageOf(await rpcTo(app, 'no/such')).error === undefined) throw new Error('messageOf failed');`,
    `const route = (await app.inject('/guide')).body;`,
    `const { mcp } = await mcpClient(app);`,
    `const tool = textOf(await mcp.callTool({ name: 'probe_guide', arguments: {} }));`,
    `if (tool !== guideText || route !== guideText) throw new Error('text/markdown result not raw: ' + JSON.stringify({ tool, route }));`,
    `await mcp.close();`,
    `await app.close();`,
  ].join('\n'),
};

/** Stages, in order: each adds its peers to the previous stages' install. */
export const stages: readonly Stage[] = [
  rootAndCatalog,
  contentAndBuild,
  openapi,
  fastify,
  mcp,
  mcpTesting,
];
