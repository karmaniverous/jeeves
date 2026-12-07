/**
 * 0.13.0 baseline for the OpenAPI document (0.14.0 row V1): without options,
 * the generator writes exactly what 0.13.0 wrote.
 *
 * @remarks
 * `openapi-0.13.0.json` was written by 0.13.0's `writeOpenApiDocument` from
 * {@link fixtureCatalog}, before any 0.14.0 change. Every option 0.14.0 adds
 * must leave it byte for byte the same when not given. Never regenerate it.
 *
 * @module
 */

import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { buildOpenApiDocument } from '../../openapi/buildOpenApiDocument.js';
import {
  checkOpenApiDrift,
  writeOpenApiDocument,
} from '../../openapi/writeOpenApiDocument.js';
import { fixtureCatalog, fixtureInfo } from './openApiFixtureCatalog.js';

const baselineFile = fileURLToPath(
  new URL('openapi-0.13.0.json', import.meta.url),
);
const baseline = readFileSync(baselineFile, 'utf8').replace(/\r\n/g, '\n');

describe('OpenAPI document, 0.13.0 baseline', () => {
  it('builds the 0.13.0 document without options', () => {
    expect(
      JSON.stringify(
        buildOpenApiDocument(fixtureCatalog, fixtureInfo),
        null,
        2,
      ) + '\n',
    ).toBe(baseline);
    expect(
      JSON.stringify(
        buildOpenApiDocument(fixtureCatalog, fixtureInfo, {}),
        null,
        2,
      ) + '\n',
    ).toBe(baseline);
  });

  it('writes the 0.13.0 file and finds no drift against it', () => {
    const file = join(
      mkdtempSync(join(tmpdir(), 'jeeves-baseline-')),
      'a.json',
    );
    writeOpenApiDocument(fixtureCatalog, fixtureInfo, file);
    expect(readFileSync(file, 'utf8')).toBe(baseline);
    expect(
      checkOpenApiDrift(fixtureCatalog, fixtureInfo, baselineFile),
    ).toEqual({ ok: true });
  });
});
