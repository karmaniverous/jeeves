import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { reachedPackages } from './reachedPackages.js';

const dir = mkdtempSync(join(tmpdir(), 'jeeves-reached-'));
afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

const file = (name: string, code: string): string => {
  const path = join(dir, name);
  writeFileSync(path, code);
  return path;
};

describe('reachedPackages', () => {
  it('follows relative modules transitively, once, and skips built-ins', () => {
    mkdirSync(join(dir, 'chunks'), { recursive: true });
    file(
      'chunks/a.js',
      "import 'zod/mini';\nexport * from './b.js';\nimport('./a.js');\n",
    );
    file(
      'chunks/b.js',
      "import x from '@scope/pkg/sub';\nimport { y } from 'node:fs';\nexport { x, y };\n",
    );
    const entry = file(
      'entry.js',
      "import { a } from './chunks/a.js';\nconst f = await import('fastify');\nexport { a, f };\n",
    );
    expect([...reachedPackages(entry)].sort()).toEqual([
      '@scope/pkg',
      'fastify',
      'zod',
    ]);
  });

  it('reports nothing for a file with no imports', () => {
    expect([
      ...reachedPackages(file('none.js', 'export const n = 1;\n')),
    ]).toEqual([]);
  });
});
