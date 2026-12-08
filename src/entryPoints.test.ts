/**
 * Each entry point exports exactly what spec §5 Design 5.1 lists (dev-plan
 * step 16): values and types, read with the TypeScript checker. The root is
 * every 0.7.0 export (from the verbatim 0.7.0 declarations) plus the two
 * types 0.8.0 adds.
 *
 * @module
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const src = import.meta.dirname;

const ENTRIES = {
  root: 'index.ts',
  catalog: 'catalog/index.ts',
  openapi: 'openapi/index.ts',
  fastify: 'fastify/index.ts',
  mcp: 'mcp/index.ts',
  build: 'build/index.ts',
  content: 'content/index.ts',
  mcpTesting: 'mcp/testing/index.ts',
} as const;

const oldDeclarations = readFileSync(
  join(src, 'test', 'baseline-0.7.0', 'api-0.7.0.d.ts'),
  'utf8',
);
const rootAt070 = [
  ...oldDeclarations.matchAll(/^export (?:type )?\{([\s\S]*?)\};?$/gm),
].flatMap((m) =>
  m[1]
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
);

/** `/content` (spec 5.3, 5.13), also re-exported from the root. */
const CONTENT = [
  'ContentPart',
  'ContentRecipe',
  'JsonValue',
  'PlatformContentName',
  'RenderSkillInput',
  'composeMarkdown',
  'fileSource',
  'packageSource',
  'platformContent',
  'renderSkill',
  // Named in the factories' signatures, so TypeDoc documents them (PR 2).
  'FileSource',
  'PackageSource',
];

/** Spec 5.1, as amended 2026-10-28 and 2026-10-29 (#149, #151). */
const EXPECTED: Record<keyof typeof ENTRIES, string[]> = {
  root: [
    ...rootAt070,
    'CatalogToolSelection',
    'PluginContext',
    'computeInsiderKey',
    'computeOutsiderKeyWithExpiry',
    'computePathKey',
    'unknownArgs',
    'valuelessArgs',
    // 0.10.0 (spec 5c, #164).
    'JEEVES_CONFIG_INVALID',
    'JEEVES_CONFIG_QUERY_INVALID',
    'JEEVES_RESPONSE_VALIDATION',
    'SERVER_ERROR_MESSAGE',
    'errorBody',
    // The #167 change (spec 5d.2).
    'HandlerLogger',
    'JEEVES_CONFIG_READ_FAILED',
    'JEEVES_CONFIG_WRITE_FAILED',
    // 0.13.0 (spec 5.13): the /content re-exports, and composeContent with
    // the types its signature names.
    ...CONTENT,
    'ComposeContentOptions',
    'ContentLogger',
    'composeContent',
    // 0.13.0 (spec 5.9): config redaction, the handlers' option types and
    // the refused write-back's code.
    'REDACTED',
    'redactConfig',
    'RedactConfigOptions',
    'ConfigQueryHandlerOptions',
    'ConfigApplyHandlerOptions',
    'JEEVES_CONFIG_REDACTED_WRITE',
    // 0.13.0 (spec 5.11): createServiceCli's options; 5.16 (Q25c): the
    // apiKey option's type and the function types it names.
    'ServiceCliOptions',
    'ServiceCliApiKeyOptions',
    'ApiKeyResolver',
    'ApiKeyHint',
    // 0.13.0 (spec 5.8): the consumer area of a parent's config.
    'consumersSchema',
    'ConsumerConfigs',
  ],
  catalog: [
    'AuthScheme',
    'AuthSpec',
    'Catalog',
    'CatalogClient',
    'CatalogClientError',
    'CatalogClientErrorDetails',
    'CatalogClientOptions',
    'CatalogDefinitionError',
    'CatalogEntry',
    'CatalogInput',
    'CatalogRequest',
    'CatalogResponse',
    'CatalogToolAnnotations',
    'CatalogToolDefinition',
    'CatalogToolOptions',
    // 0.15.0 (Decision 127): the shared tool settings.
    'CatalogToolPresets',
    'CatalogToolSettings',
    'CatalogTransport',
    'ClientAuth',
    'ClientResponse',
    'Credential',
    'EntryKind',
    'ErrorBody',
    'HasRawBody',
    'HttpTransportOptions',
    'IsJsonEntry',
    'Secret',
    'SlotInput',
    'attachCredential',
    'applyToolPresets',
    'buildCatalogRequest',
    'catalogToolDefinition',
    'catalogToolSettingsSchema',
    'createCatalogClient',
    'credentialOf',
    'defineCatalog',
    'errorBodySchema',
    'httpTransport',
    'queryArray',
    'standardEntries',
    'toToolName',
    'toolInputToRequest',
    'toolResultFromResponse',
  ],
  openapi: [
    'OpenApiDocument',
    'OpenApiDriftResult',
    'OpenApiInfo',
    'OpenApiOAuth2Options',
    'OpenApiOptions',
    'buildOpenApiDocument',
    'checkOpenApiDrift',
    'writeOpenApiDocument',
  ],
  fastify: [
    'CatalogHandler',
    'CatalogHandlers',
    'CatalogRouteLogger',
    'DefineErrorOptions',
    'ErrorStatus',
    'HandlerErrorBody',
    'HandlerResult',
    'HttpErrorStatus',
    'JEEVES_RESPONSE_VALIDATION',
    'RegisterCatalogRoutesOptions',
    'RegisterErrorHandlersOptions',
    'SERVER_ERROR_MESSAGE',
    'defineError',
    'errorBody',
    'registerErrorHandlers',
    'RequestInput',
    'ResponseHeaders',
    'SlotValue',
    'StandardCatalogHandlers',
    'StandardHandlerSources',
    'StandardHandlersOptions',
    'SuccessStatus',
    'registerCatalogRoutes',
    'registerOpenApiRoute',
    'standardHandlers',
  ],
  // #136.
  mcp: [
    'CatalogMcpContent',
    'CatalogMcpServerFactory',
    'CatalogMcpServerOptions',
    'MCP_PATH',
    'McpAuthenticate',
    'McpEndpointOptions',
    'McpSkill',
    'McpToolSettings',
    'createCatalogMcpServer',
    'credentialHeaderNames',
    'injectTransport',
    'prepareCatalogMcpServer',
    'registerMcpEndpoint',
    // 0.13.0 (spec 5.5): function-valued instructions and skill text.
    'McpEndpointSkill',
    'McpText',
  ],
  // 0.13.0 (spec 5.1, 5.13).
  build: ['MarkdownPlugin', 'markdownPlugin'],
  content: CONTENT,
  // 0.13.0 (spec 5.16, Q25a).
  mcpTesting: [
    'INITIALIZE',
    'injectFetchFor',
    'mcpClient',
    'McpClientOptions',
    'McpRequestOptions',
    'messageOf',
    'resultOf',
    'rpcTo',
    'textOf',
  ],
};

const files = Object.values(ENTRIES).map((e) => join(src, e));
const program = ts.createProgram(files, {
  module: ts.ModuleKind.NodeNext,
  moduleResolution: ts.ModuleResolutionKind.NodeNext,
  target: ts.ScriptTarget.ES2022,
  strict: true,
  skipLibCheck: true,
  resolveJsonModule: true,
  noEmit: true,
});
const checker = program.getTypeChecker();

/** Every export name (value or type) of a source file, sorted. */
function exportNames(file: string): string[] {
  const sourceFile = program.getSourceFile(file);
  if (!sourceFile) throw new Error(`not in program: ${file}`);
  const symbol = checker.getSymbolAtLocation(sourceFile);
  if (!symbol) throw new Error(`no module symbol: ${file}`);
  return checker
    .getExportsOfModule(symbol)
    .map((s) => s.name)
    .sort();
}

describe('entry-point exports (spec 5.1)', () => {
  it.each(Object.entries(ENTRIES))(
    '%s exports exactly its 5.1 list',
    (name, entry) => {
      expect(exportNames(join(src, entry))).toEqual(
        [...EXPECTED[name as keyof typeof ENTRIES]].sort(),
      );
    },
    60_000,
  );
});
