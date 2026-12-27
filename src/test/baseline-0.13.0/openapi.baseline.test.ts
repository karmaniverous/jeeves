/**
 * 0.13.0 baseline for the OpenAPI document (0.14.0 row V1): without options,
 * the generator writes what 0.13.0 wrote, apart from the descriptions'
 * wording.
 *
 * @remarks
 * `openapi-0.13.0.json` was written by 0.13.0's `writeOpenApiDocument` from
 * {@link fixtureCatalog}, before any 0.14.0 change. Every option 0.14.0 adds
 * must leave its structure the same when not given. Never regenerate it.
 *
 * @module
 */

import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { configQuerySchema } from '../../catalog/standardEntries.js';
import { buildOpenApiDocument } from '../../openapi/buildOpenApiDocument.js';
import {
  checkOpenApiDrift,
  writeOpenApiDocument,
} from '../../openapi/writeOpenApiDocument.js';
import { withoutDescriptions } from '../withoutDescriptions.js';
import { fixtureCatalog, fixtureInfo } from './openApiFixtureCatalog.js';

const baseline = withoutDescriptions(
  readFileSync(
    fileURLToPath(new URL('openapi-0.13.0.json', import.meta.url)),
    'utf8',
  ),
);

describe('OpenAPI document, 0.13.0 baseline', () => {
  it.each([
    ['without options', undefined],
    ['with empty options', {}],
  ])('builds the 0.13.0 document %s', (_, options) => {
    const document = buildOpenApiDocument(fixtureCatalog, fixtureInfo, options);
    expect(withoutDescriptions(JSON.stringify(document))).toBe(baseline);
  });

  it('carries the description of every entry and of its fields', () => {
    const { paths } = buildOpenApiDocument(fixtureCatalog, fixtureInfo);
    const operations = Object.values(paths ?? {}).flatMap(
      (item) =>
        Object.values(item) as {
          operationId: string;
          description?: string;
          parameters?: { name: string; schema?: { description?: string } }[];
        }[],
    );
    expect(
      Object.fromEntries(operations.map((o) => [o.operationId, o.description])),
    ).toEqual(
      Object.fromEntries(
        fixtureCatalog.entries.map((e) => [e.name, e.description]),
      ),
    );
    const path = operations
      .find((o) => o.operationId === 'config')
      ?.parameters?.find((p) => p.name === 'path');
    expect(path).toHaveProperty(
      'schema.description',
      configQuerySchema.shape.path.unwrap().description,
    );
  });

  it('writes the 0.13.0 file, as 2-space JSON, and finds no drift against it', () => {
    const file = join(
      mkdtempSync(join(tmpdir(), 'jeeves-baseline-')),
      'a.json',
    );
    writeOpenApiDocument(fixtureCatalog, fixtureInfo, file);
    const written = readFileSync(file, 'utf8');
    expect(withoutDescriptions(written)).toBe(baseline);
    expect(written).toBe(`${JSON.stringify(JSON.parse(written), null, 2)}\n`);
    expect(checkOpenApiDrift(fixtureCatalog, fixtureInfo, file)).toEqual({
      ok: true,
    });
  });
});
