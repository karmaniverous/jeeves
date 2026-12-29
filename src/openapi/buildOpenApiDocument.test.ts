import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { defineCatalog } from '../catalog/defineCatalog.js';
import { standardEntries } from '../catalog/standardEntries.js';
import {
  checkOpenApiDrift,
  writeOpenApiDocument,
} from './writeOpenApiDocument.js';

const info = { title: 'Acme API', version: '1.2.3' };

const catalog = defineCatalog(
  standardEntries('acme', { auth: { config: 'none' } }),
);

describe('writeOpenApiDocument and checkOpenApiDrift', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jeeves-openapi-'));

  it(
    'reports drift after a catalog change, with the differing lines',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'The check passes although the committed API document is out of date.',
      },
    },
    () => {
      const file = join(dir, 'drift.json');
      writeOpenApiDocument(catalog, info, file);
      const result = checkOpenApiDrift(
        catalog,
        { ...info, version: '9.9.9' },
        file,
      );
      expect(result.ok).toBe(false);
      expect(result.diff).toContain('-     "version": "1.2.3"');
      expect(result.diff).toContain('+     "version": "9.9.9"');
    },
  );
});
