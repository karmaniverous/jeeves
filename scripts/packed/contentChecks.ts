/**
 * Packed-consumer checks for the 0.13.0 content entry points: `/content`
 * and `/catalog` import and run with Node built-ins blocked (spec 5.3), and
 * the types-only `/markdown` entry point types `.md` imports under
 * `Bundler` and `NodeNext`, referenced either way (spec 5.2). Writes
 * temporary files under the consumer project.
 *
 * @module
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { fail, node, ownTypeErrors, pass } from './exec.js';
import { pkg } from './packageInfo.js';

/** Loader hooks that refuse every Node built-in. */
const BLOCK_HOOKS = [
  `import { builtinModules } from 'node:module';`,
  `export async function resolve(specifier, context, next) {`,
  `  if (specifier.startsWith('node:') || builtinModules.includes(specifier))`,
  `    throw new Error('Node built-in blocked: ' + specifier);`,
  `  return next(specifier, context);`,
  `}`,
].join('\n');

/** Probe run with built-ins blocked: imports and exercises each export. */
const BROWSER_PROBE = [
  `const content = await import('${pkg.name}/content');`,
  `const expected = ['composeMarkdown', 'fileSource', 'packageSource', 'platformContent', 'renderSkill'];`,
  `if (JSON.stringify(Object.keys(content).sort()) !== JSON.stringify(expected)) throw new Error('exports: ' + Object.keys(content));`,
  `if (content.composeMarkdown(['a', 'b']) !== 'a\\n\\nb\\n') throw new Error('composeMarkdown');`,
  `const skill = content.renderSkill({ name: 'p', description: 'P.', body: 'B', frontmatter: { license: 'MIT' } });`,
  `if (skill !== '---\\nname: p\\ndescription: >-\\n  P.\\nlicense: "MIT"\\n---\\n\\nB\\n') throw new Error('renderSkill: ' + skill);`,
  `if (content.platformContent.destructiveConfirmation.trim() === '') throw new Error('platformContent');`,
  `const part = content.packageSource('@scope/skills', 'intro', { onMissing: 'fallback', fallback: 'F' });`,
  `if (part.kind !== 'package' || part.ref !== 'intro' || !Object.isFrozen(part)) throw new Error('packageSource');`,
  `if (content.fileSource('a.md', { select: { heading: 'A' } }).select.heading !== 'A') throw new Error('fileSource');`,
  `let invalid = false; try { content.packageSource('../x', 'a'); } catch { invalid = true; }`,
  `if (!invalid) throw new Error('packageSource accepted a path as a package name');`,
  `const catalog = await import('${pkg.name}/catalog');`,
  `if (typeof catalog.defineCatalog !== 'function') throw new Error('catalog');`,
  `let blocked = false; try { await import('node:fs'); } catch { blocked = true; }`,
  `if (!blocked) throw new Error('built-ins were not blocked');`,
].join('\n');

/**
 * Import `/content` and `/catalog` from the installed tarball with every
 * Node built-in refused by a loader hook.
 *
 * @param consumer - Consumer project (the tarball installed).
 */
export function checkBrowserSafe(consumer: string): void {
  const dir = join(consumer, 'browser-safe');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'hooks.mjs'), BLOCK_HOOKS);
  writeFileSync(
    join(dir, 'register.mjs'),
    `import { register } from 'node:module';\nregister('./hooks.mjs', import.meta.url);\n`,
  );
  writeFileSync(join(dir, 'probe.mjs'), BROWSER_PROBE);
  try {
    node(
      ['--import', './browser-safe/register.mjs', './browser-safe/probe.mjs'],
      consumer,
    );
  } catch {
    fail('browser-safe: /content or /catalog needs a Node built-in');
  }
  pass('browser-safe: /content and /catalog run with Node built-ins blocked');
}

/**
 * The two ways a consumer references the `/markdown` types, and a control
 * that references them neither way (and must fail).
 */
const FORMS = ['reference', 'types', 'none'] as const;
/** Module resolution modes the types must work under. */
const RESOLUTIONS = [
  { moduleResolution: 'Bundler', module: 'ESNext' },
  { moduleResolution: 'NodeNext', module: 'NodeNext' },
] as const;

/**
 * Type-check a `.md` import in small projects: a triple-slash reference or
 * `compilerOptions.types`, under `Bundler` and `NodeNext`; a control with
 * neither must fail.
 *
 * @param consumer - Consumer project (the tarball installed).
 */
export function checkMarkdownTypes(consumer: string): void {
  for (const form of FORMS)
    for (const resolution of RESOLUTIONS) {
      const label = `${form}, ${resolution.moduleResolution}`;
      const dir = join(
        consumer,
        `markdown-${form}-${resolution.moduleResolution}`,
      );
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'part.md'), '# Part\n');
      writeFileSync(
        join(dir, 'check.ts'),
        [
          ...(form === 'reference'
            ? [`/// <reference types="${pkg.name}/markdown" />`]
            : []),
          `import part from './part.md';`,
          `export const text: string = part;`,
          '',
        ].join('\n'),
      );
      writeFileSync(
        join(dir, 'tsconfig.json'),
        JSON.stringify({
          compilerOptions: {
            ...resolution,
            target: 'ES2022',
            strict: true,
            noEmit: true,
            skipLibCheck: false,
            types: form === 'types' ? [`${pkg.name}/markdown`] : [],
          },
          include: ['check.ts'],
        }),
      );
      const errors = ownTypeErrors(dir, pkg.name);
      if (form === 'none') {
        // The control must fail for the right reason: the `.md` module
        // can't be resolved (TS2307), not a broken project.
        const unresolved = errors.filter(
          (e) => e.includes('error TS2307:') && e.includes('./part.md'),
        );
        if (unresolved.length === 0 || unresolved.length !== errors.length)
          fail(
            `/markdown types: the control (${label}) should fail only with TS2307 on ./part.md:\n${errors.join('\n')}`,
          );
        continue;
      }
      if (errors.length > 0)
        fail(`/markdown types (${label}):\n${errors.join('\n')}`);
      pass(`/markdown types: ${label} ok`);
    }
}
