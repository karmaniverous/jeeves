/**
 * Library entry points (spec 5.1), shared by `rollup.config.ts` and the
 * packed-consumer check.
 *
 * @module
 */

/** One entry point: its source and the scoped dependencies it may import. */
export interface LibraryEntry {
  /** Source file. */
  input: string;
  /**
   * Optional peers only this entry point may import (code and declarations).
   * The root and `catalog` entry points import none, so they work without
   * Fastify or the OpenAPI library installed (spec 5a.1).
   */
  scoped: readonly string[];
  /**
   * The entry point must run in a browser: the build fails if its output,
   * or any chunk it loads, imports a Node built-in (spec 5.3).
   */
  browserSafe?: true;
}

/** Output name (under `dist/`, without extension) to entry point. */
export const libraryEntries = {
  index: { input: 'src/index.ts', scoped: [] },
  'catalog/index': {
    input: 'src/catalog/index.ts',
    scoped: [],
    browserSafe: true,
  },
  'openapi/index': { input: 'src/openapi/index.ts', scoped: ['zod-openapi'] },
  'fastify/index': {
    input: 'src/fastify/index.ts',
    scoped: ['fastify'],
  },
  'mcp/index': {
    input: 'src/mcp/index.ts',
    scoped: ['@modelcontextprotocol/server', 'fastify'],
  },
  'mcp/testing/index': {
    input: 'src/mcp/testing/index.ts',
    scoped: ['@modelcontextprotocol/client', 'fastify'],
  },
  'build/index': { input: 'src/build/index.ts', scoped: [] },
  'content/index': {
    input: 'src/content/index.ts',
    scoped: [],
    browserSafe: true,
  },
} as const satisfies Record<string, LibraryEntry>;

/**
 * Regular dependencies only the `fastify` entry point may reach at run time
 * (they belong with Fastify), so the root, `catalog` and `openapi` entry
 * points never load them.
 */
export const fastifyOnlyPackages: readonly string[] = ['@fastify/error'];

/** Entry points that must not import Node built-ins. */
export const browserSafeEntries: readonly string[] = Object.entries(
  libraryEntries,
)
  .filter(([, entry]: [string, LibraryEntry]) => entry.browserSafe === true)
  .map(([name]) => name);

/** Every scoped package, de-duplicated. */
export const scopedPackages: readonly string[] = [
  ...new Set(Object.values(libraryEntries).flatMap((e) => e.scoped)),
];
