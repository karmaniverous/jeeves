/**
 * Rollup config: the shared preset from `@karmaniverous/repo-tools`, plus
 * what only this package needs: the version inlined, `.md` imports, a guard
 * on what each entry point may import, and the types-only `/markdown` entry.
 *
 * @module
 */
import { readFileSync } from 'node:fs';

import { createRollupConfig } from '@karmaniverous/repo-tools/rollup';
import replacePlugin from '@rollup/plugin-replace';
import type { Plugin, RollupOptions } from 'rollup';

import { browserSafeEntries, libraryEntries } from './entry-points.js';
import {
  type DeclaredDependencies,
  entryDependencyGuardPlugin,
} from './rollup-plugin-entry-deps.js';
import { markdownPlugin } from './src/build/markdownPlugin.js';

/** Read, not imported: Rollup 4 writes this file's JSON imports as `assert`. */
const pkg = JSON.parse(
  readFileSync('package.json', 'utf8'),
) as DeclaredDependencies & { version: string };

/** A value per entry point, keyed by output name. */
const perEntry = <T>(
  value: (entry: (typeof libraryEntries)[keyof typeof libraryEntries]) => T,
): Record<string, T> =>
  Object.fromEntries(
    Object.entries(libraryEntries).map(([name, entry]) => [name, value(entry)]),
  );

/** Guard each entry point's imports against undeclared or scoped packages. */
const entryGuard = (): Plugin =>
  entryDependencyGuardPlugin(
    pkg,
    perEntry(({ scoped }) => scoped),
    browserSafeEntries,
  );

/**
 * Emit the types-only `@karmaniverous/jeeves/markdown` entry point (spec
 * 5.2): `src/md.d.ts` verbatim, since a wildcard `declare module` can't go
 * through rollup-plugin-dts, and an `index.d.ts` that references it. The
 * index is a module, which a wildcard `declare module` can't be in, so the
 * entry point can also be imported, as the shared pack check does.
 */
const markdownTypes = (): Plugin => ({
  name: 'markdown-types',
  generateBundle() {
    this.emitFile({
      type: 'asset',
      fileName: 'markdown/md.d.ts',
      source: readFileSync('src/md.d.ts', 'utf8'),
    });
    this.emitFile({
      type: 'asset',
      fileName: 'markdown/index.d.ts',
      source: '/// <reference path="./md.d.ts" />\nexport {};\n',
    });
  },
});

/** A build with more plugins, run after its own. */
const withPlugins = (
  config: RollupOptions,
  ...plugins: Plugin[]
): RollupOptions => ({ ...config, plugins: [config.plugins, plugins] });

// The preset returns the library, its types, then each command.
const [library, types, ...commands] = createRollupConfig({
  entries: perEntry(({ input }) => input),
  bin: { jeeves: 'src/cli/jeeves/index.ts' },
  plugins: () => [
    replacePlugin({
      __JEEVES_CORE_VERSION__: pkg.version,
      preventAssignment: true,
    }),
    markdownPlugin(),
  ],
});

export default [
  withPlugins(library, entryGuard()),
  withPlugins(types, entryGuard(), markdownTypes()),
  ...commands,
];
