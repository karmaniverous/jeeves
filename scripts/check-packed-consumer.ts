/**
 * Packed-consumer check for the library entry points (spec 5.1, 5.13).
 *
 * @remarks
 * Run with `npm run check:packed` (which builds first). Packs the package
 * and checks the tarball's file list (`content/platform/` ships; the CLI's
 * AGENTS and SOUL sources don't), then:
 *
 * 1. installs the tarball, and nothing else, into a temporary
 *    `moduleResolution: Bundler` project; proves npm installed none of the
 *    optional peers and no entry point's packed code reaches a scoped
 *    package it may not import, nor any but `/fastify` a Fastify-only
 *    dependency such as `@fastify/error` (`entry-points.ts`); then proves each
 *    entry point type-checks and imports, stage by stage
 *    (`packed/stages.ts`), adding each stage's peers first;
 * 2. imports `/content` and `/catalog` with Node built-ins blocked, and
 *    type-checks `.md` imports through `/markdown` (`packed/contentChecks.ts`);
 * 3. installs the tarball alone into a temporary global prefix and runs
 *    `/fastify` from that copy with the consumer project's own Zod and
 *    Fastify (`packed/globalProbe.ts`; Decisions 88, 89).
 *
 * Exits non-zero on the first failure.
 *
 * @module
 */

import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  fastifyOnlyPackages,
  libraryEntries,
  scopedPackages,
} from '../entry-points.js';
import {
  checkBrowserSafe,
  checkMarkdownTypes,
} from './packed/contentChecks.js';
import {
  fail,
  INSTALL_FLAGS,
  node,
  npm,
  ownTypeErrors,
  pass,
  repo,
} from './packed/exec.js';
import { GLOBAL_PROBE } from './packed/globalProbe.js';
import { pkg } from './packed/packageInfo.js';
import { reachedPackages } from './packed/reachedPackages.js';
import { PROBE_CATALOG, stages } from './packed/stages.js';

/** Files the tarball must contain. */
const requiredFiles = [
  'package.json',
  ...Object.values(pkg.exports).flatMap((e) =>
    (typeof e === 'string' ? [e] : [e.import, e.types])
      .filter((p) => p !== undefined)
      .map((p) => p.replace(/^\.\//, '')),
  ),
  ...Object.values(pkg.jeeves.content),
  'dist/cli/jeeves/index.js',
];
/** Directories the tarball must contain at least one file under. */
const requiredDirs = [
  'content/platform/',
  'skills/general/',
  'skills/openclaw/',
  'skills/self-hosted/',
];
/** Files the tarball must not contain (spec 5.7, Q6). */
const forbiddenFiles = ['content/agents-section.md', 'content/soul-section.md'];

const work = mkdtempSync(join(tmpdir(), 'jeeves-packed-'));
pass(`working in ${work}`);

// Pack and check the file list.
const [packed] = JSON.parse(
  npm(['pack', '--json', '--pack-destination', work], repo),
) as { filename: string; files: { path: string }[] }[];
const files = new Set(packed.files.map((f) => f.path.replace(/\\/g, '/')));
for (const f of requiredFiles) if (!files.has(f)) fail(`tarball lacks ${f}`);
for (const d of requiredDirs)
  if (![...files].some((f) => f.startsWith(d))) fail(`tarball lacks ${d}`);
for (const f of forbiddenFiles) if (files.has(f)) fail(`tarball has ${f}`);
pass(`tarball ok (${String(files.size)} files)`);

// Consumer project.
const consumer = join(work, 'consumer');
mkdirSync(consumer);
writeFileSync(
  join(consumer, 'package.json'),
  JSON.stringify(
    {
      name: 'consumer',
      private: true,
      type: 'module',
      dependencies: { [pkg.name]: `file:${join(work, packed.filename)}` },
      devDependencies: { '@types/node': pkg.devDependencies['@types/node'] },
    },
    null,
    2,
  ),
);
writeFileSync(
  join(consumer, 'tsconfig.json'),
  JSON.stringify({
    compilerOptions: {
      module: 'ESNext',
      moduleResolution: 'Bundler',
      target: 'ES2022',
      lib: ['ES2022'],
      strict: true,
      noEmit: true,
      skipLibCheck: false,
      types: ['node'],
    },
    include: ['check.ts'],
  }),
);
npm(INSTALL_FLAGS, consumer);

// npm installs no optional peer, so the root and `/catalog` run without them.
const NO_PEERS = [
  ...Object.keys(pkg.peerDependencies),
  'fastify-type-provider-zod',
];
for (const entry of readdirSync(join(consumer, 'node_modules'), {
  recursive: true,
  encoding: 'utf8',
})) {
  const parts = entry.split(/[\\/]/);
  // A package directory: `node_modules/<name>` or `node_modules/@scope/<name>`.
  const name = parts.at(-2)?.startsWith('@')
    ? parts.slice(-2).join('/')
    : (parts.at(-1) ?? '');
  const parent = parts.at(name.includes('/') ? -3 : -2);
  if (parent === 'node_modules' || parts.length <= name.split('/').length)
    if (NO_PEERS.includes(name))
      fail(`${entry} was installed with the tarball alone`);
}
pass('tarball alone installs no optional peer');

// No entry point's packed code reaches a scoped dependency it may not use.
const installedRoot = join(consumer, 'node_modules', ...pkg.name.split('/'));
for (const [name, { scoped }] of Object.entries(libraryEntries)) {
  const allowed: readonly string[] = scoped;
  const reached = reachedPackages(join(installedRoot, 'dist', `${name}.js`));
  const banned = scopedPackages.filter(
    (p) => reached.has(p) && !allowed.includes(p),
  );
  if (banned.length > 0) fail(`dist/${name}.js reaches ${banned.join(', ')}`);
  if (name !== 'fastify/index') {
    const fastifyOnly = fastifyOnlyPackages.filter((p) => reached.has(p));
    if (fastifyOnly.length > 0)
      fail(`dist/${name}.js reaches ${fastifyOnly.join(', ')}`);
  }
}
pass(
  'entry points reach only their own scoped dependencies; only /fastify reaches @fastify/error',
);

// Browser safety and `.md` types, before any peer is installed.
checkBrowserSafe(consumer);
checkMarkdownTypes(consumer);

/** `name@range` for each package, from a dependency map. */
const ranges = (
  label: string,
  names: readonly string[],
  from: Record<string, string>,
): string[] =>
  names.map((p) => {
    const range = from[p] as string | undefined;
    if (!range) fail(`${label}: ${p} has no declared range`);
    return `${p}@${range}`;
  });

const proven: string[] = [];
const typeProbes: string[] = [];

for (const stage of stages) {
  const installs = [
    ...ranges(stage.label, stage.peers ?? [], pkg.peerDependencies),
    ...ranges(stage.label, stage.devPackages ?? [], pkg.devDependencies),
  ];
  if (installs.length > 0) npm([...INSTALL_FLAGS, ...installs], consumer);
  proven.push(...stage.entries);
  if (stage.typeProbe) typeProbes.push(stage.typeProbe);
  const specifiers = proven.map((e) => `${pkg.name}${e}`);
  writeFileSync(
    join(consumer, 'check.ts'),
    specifiers
      .map(
        (s, i) =>
          `import * as m${String(i)} from '${s}';\nvoid m${String(i)};\n`,
      )
      .join('') +
      [PROBE_CATALOG, ...typeProbes].join('\n') +
      '\n',
  );
  const typeErrors = ownTypeErrors(consumer, pkg.name);
  if (typeErrors.length > 0)
    fail(
      `${stage.label}: type check of ${specifiers.join(', ')} failed:\n${typeErrors.join('\n')}`,
    );
  try {
    node(
      [
        '--input-type=module',
        '-e',
        [
          ...specifiers.map((s) => `await import('${s}');`),
          stage.probe ?? '',
        ].join('\n'),
      ],
      consumer,
    );
  } catch {
    fail(`${stage.label}: runtime import of ${specifiers.join(', ')} failed`);
  }
  pass(`${stage.label}: ${specifiers.join(', ')} ok`);
}

// Global install, alone: the copy a globally installed service may share.
const prefix = join(work, 'global');
mkdirSync(prefix);
npm(
  [
    ...INSTALL_FLAGS,
    '--global',
    '--prefix',
    prefix,
    join(work, packed.filename),
  ],
  work,
);
const globalRoot = join(
  prefix,
  ...(process.platform === 'win32' ? [] : ['lib']),
  'node_modules',
  ...pkg.name.split('/'),
);
if (!existsSync(join(globalRoot, 'package.json')))
  fail(`global install: ${globalRoot} not found`);
try {
  node(['--input-type=module', '-e', GLOBAL_PROBE], consumer, {
    JEEVES_ROOT: globalRoot,
  });
} catch {
  fail('global install: /fastify probe failed');
}
pass(
  "global install: /fastify ok with no peers beside it, the consumer's Zod and Fastify",
);

pass('all stages passed');
