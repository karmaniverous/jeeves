import { builtinModules } from 'node:module';

import type { OutputBundle, Plugin } from 'rollup';

/** Dependency maps from `package.json` relevant to published output. */
export interface DeclaredDependencies {
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  peerDependenciesMeta?: Record<string, { optional?: boolean }>;
}

/**
 * Reduce a module specifier to its npm package name.
 *
 * @param specifier - Bare module specifier (e.g. `@scope/pkg/sub`).
 * @returns The package name (e.g. `@scope/pkg`).
 */
export function packageNameOf(specifier: string): string {
  const parts = specifier.split('/');
  return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
}

/**
 * Rollup `external` predicate for a list of packages: a package and any of
 * its subpaths (e.g. `zod-openapi/api`). Matching subpaths keeps them out of
 * the bundle, so the entry guard sees them as imports of their package.
 *
 * @param packages - Package names to keep external.
 * @returns Whether a module id is one of the packages or a subpath of one.
 */
export function externalMatcher(
  packages: readonly string[],
): (id: string) => boolean {
  return (id) => packages.some((p) => id === p || id.startsWith(`${p}/`));
}

/**
 * Find bare-module imports that consumers could not resolve from the
 * published package's declared runtime dependencies, or that this entry
 * point may not import.
 *
 * @remarks
 * An optional peer (`peerDependenciesMeta[name].optional`) counts as
 * declared only for an entry point that lists it in `allowed`: consumers of
 * any other entry point may not have it installed. A package in `scoped`
 * (a dependency only some entry points need, e.g. Fastify) likewise counts
 * only for an entry point that lists it in `allowed`, so importing another
 * entry point never loads it.
 *
 * Core declares `fastify` and `zod-openapi` as optional peers (spec
 * Decision 89). The rule reads `package.json` generically, so it also covers
 * any future entry point (e.g. `/mcp`, #136).
 *
 * @param imports - Module specifiers imported by the emitted output.
 * @param pkg - Declared `dependencies` / `peerDependencies` /
 *   `peerDependenciesMeta`.
 * @param allowed - Optional peers and scoped packages this entry point may
 *   import.
 * @param scoped - Dependencies only the entry points that allow them may
 *   import.
 * @returns Sorted, de-duplicated package names that are undeclared.
 */
export function findUndeclaredImports(
  imports: Iterable<string>,
  pkg: DeclaredDependencies,
  allowed: readonly string[] = [],
  scoped: readonly string[] = [],
): string[] {
  const isRestricted = (name: string): boolean =>
    pkg.peerDependenciesMeta?.[name]?.optional === true ||
    scoped.includes(name);
  const declared = new Set(
    [
      ...Object.keys(pkg.dependencies ?? {}),
      ...Object.keys(pkg.peerDependencies ?? {}),
    ].filter((name) => !isRestricted(name) || allowed.includes(name)),
  );
  const undeclared = new Set<string>();
  for (const specifier of imports) {
    if (specifier.startsWith('.') || specifier.startsWith('/')) continue;
    if (isNodeBuiltin(specifier)) continue;
    const name = packageNameOf(specifier);
    if (!declared.has(name)) undeclared.add(name);
  }
  return [...undeclared].sort();
}

/**
 * Whether a module specifier names a Node built-in (`node:fs`, `fs`,
 * `fs/promises`).
 *
 * @param specifier - Module specifier.
 * @returns True for a Node built-in.
 */
export const isNodeBuiltin = (specifier: string): boolean =>
  specifier.startsWith('node:') || builtinModules.includes(specifier);

/**
 * Collect the external imports an entry chunk reaches: its own, and those
 * of every shared chunk it imports, transitively.
 *
 * @param bundle - Rollup output bundle.
 * @param fileName - The entry chunk's file name.
 * @returns External module ids, de-duplicated.
 */
export function collectEntryImports(
  bundle: OutputBundle,
  fileName: string,
): string[] {
  const seen = new Set<string>();
  const external = new Set<string>();
  const visit = (name: string): void => {
    if (seen.has(name)) return;
    seen.add(name);
    const item = bundle[name];
    if (item.type !== 'chunk') return;
    for (const id of [...item.imports, ...item.dynamicImports]) {
      if (id in bundle) visit(id);
      else external.add(id);
    }
  };
  visit(fileName);
  return [...external];
}

/**
 * Rollup plugin (for the library and `.d.ts` builds) that fails the build
 * when an entry point's output, including the shared chunks it imports,
 * imports a package that is not a declared `dependency` or `peerDependency`
 * (e.g. a devDependency-only package, which nested consumer installs cannot
 * resolve), or an optional peer or scoped package that entry point is not
 * allowed to import. A browser-safe entry point also fails the build when it
 * (or a chunk it loads) imports a Node built-in (spec 5.3).
 *
 * @param pkg - Declared dependencies from `package.json`.
 * @param entries - Optional peers and scoped packages each entry point may
 *   import, keyed by entry chunk name. Every package listed for any entry
 *   point is scoped; an entry chunk not listed may import none of them.
 * @param browserSafe - Entry chunk names that may import no Node built-in.
 * @returns Rollup plugin.
 */
export function entryDependencyGuardPlugin(
  pkg: DeclaredDependencies,
  entries: Readonly<Record<string, readonly string[]>> = {},
  browserSafe: readonly string[] = [],
): Plugin {
  const scoped = [...new Set(Object.values(entries).flat())];
  return {
    name: 'entry-dependency-guard',
    generateBundle(_options, bundle) {
      const problems = Object.values(bundle).flatMap((item) => {
        if (item.type !== 'chunk' || !item.isEntry) return [];
        const imports = collectEntryImports(bundle, item.fileName);
        const undeclared = findUndeclaredImports(
          imports,
          pkg,
          entries[item.name],
          scoped,
        );
        const builtins = browserSafe.includes(item.name)
          ? [...new Set(imports.filter(isNodeBuiltin))].sort()
          : [];
        return [
          ...(undeclared.length > 0
            ? [`${item.name}: ${undeclared.join(', ')}`]
            : []),
          ...(builtins.length > 0
            ? [
                `${item.name} (browser-safe) imports Node built-ins: ${builtins.join(', ')}`,
              ]
            : []),
        ];
      });
      if (problems.length > 0) {
        this.error(
          `Published output imports packages missing from dependencies/peerDependencies, scoped packages (or optional peers) not allowed in that entry point, or Node built-ins in a browser-safe entry point: ${problems.join('; ')}`,
        );
      }
    },
  };
}
