/**
 * The `oauth2` option of the OpenAPI generator (0.14.0 V.2): the scheme, its
 * place, the alternative on bearer entries, `scopesOf`, the build-time checks,
 * and the writer and drift check.
 */
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Validator } from '@seriousme/openapi-schema-validator';
import { describe, expect, it } from 'vitest';

import { defineCatalog } from '../catalog/defineCatalog.js';
import type { CatalogEntry } from '../catalog/types.js';
import {
  fixtureCatalog as catalog,
  fixtureInfo as info,
} from '../test/baseline-0.13.0/openApiFixtureCatalog.js';
import { buildOpenApiDocument } from './buildOpenApiDocument.js';
import type { OpenApiOAuth2Options } from './oauth2Scheme.js';
import {
  checkOpenApiDrift,
  writeOpenApiDocument,
} from './writeOpenApiDocument.js';

const oauth2: OpenApiOAuth2Options = {
  authorizationUrl: '/oauth2/authorize',
  tokenUrl: '/oauth2/token',
  scopes: { read: 'Read things.', write: 'Change things.' },
};

type Security = Record<string, string[]>[];
const build = (options: OpenApiOAuth2Options = oauth2) =>
  buildOpenApiDocument(catalog, info, { oauth2: options });
const schemes = (doc: ReturnType<typeof build>) =>
  doc.components?.securitySchemes ?? {};
const security = (
  doc: ReturnType<typeof build>,
  path: string,
  method: string,
): Security =>
  (doc.paths as Record<string, Record<string, { security: Security }>>)[path][
    method
  ].security;

describe('buildOpenApiDocument oauth2', () => {
  it('writes the scheme last, as an authorization-code flow, and validates', async () => {
    const doc = build();

    expect(Object.keys(schemes(doc))).toEqual([
      'bearer',
      'query_key',
      'cookie_jeeves_session',
      'header_x_api_key',
      'oauth2',
    ]);
    expect(schemes(doc).oauth2).toEqual({
      type: 'oauth2',
      flows: {
        authorizationCode: {
          authorizationUrl: '/oauth2/authorize',
          tokenUrl: '/oauth2/token',
          scopes: oauth2.scopes,
        },
      },
    });
    const result = await new Validator().validate(
      JSON.parse(JSON.stringify(doc)) as Record<string, unknown>,
    );
    expect(result.errors).toBeUndefined();
  });

  it('writes the optional fields and a custom name when given', () => {
    const doc = build({
      ...oauth2,
      name: 'jeevesOAuth',
      description: 'Where the authorization server is enabled.',
      refreshUrl: '/oauth2/refresh',
    });

    expect(schemes(doc).oauth2).toBeUndefined();
    expect(schemes(doc).jeevesOAuth).toEqual({
      type: 'oauth2',
      description: 'Where the authorization server is enabled.',
      flows: {
        authorizationCode: {
          authorizationUrl: '/oauth2/authorize',
          tokenUrl: '/oauth2/token',
          refreshUrl: '/oauth2/refresh',
          scopes: oauth2.scopes,
        },
      },
    });
    expect(security(doc, '/things/{id}', 'delete')).toEqual([
      { bearer: [] },
      { jeevesOAuth: [] },
    ]);
  });

  it('offers the scheme right after bearer, only on entries that accept bearer', () => {
    const doc = build();

    expect(security(doc, '/things/{kind}/search', 'post')).toEqual([
      { bearer: [] },
      { oauth2: [] },
      { query_key: [] },
      { cookie_jeeves_session: [] },
    ]);
    expect(security(doc, '/config', 'get')).toEqual([
      { bearer: [] },
      { oauth2: [] },
    ]);
    expect(security(doc, '/things/{id}', 'get')).toEqual([
      { header_x_api_key: [] },
    ]);
    expect(security(doc, '/readme', 'get')).toEqual([]);
    expect(security(doc, '/status', 'get')).toEqual([]);
  });

  it('gives each bearer entry the scopes scopesOf returns, and only bearer entries are asked', () => {
    const asked: string[] = [];
    const scopesOf = (entry: CatalogEntry) => {
      asked.push(entry.name);
      return entry.kind === 'write' ? ['read', 'write'] : ['read'];
    };
    const doc = build({ ...oauth2, scopesOf });

    expect(security(doc, '/things/{id}', 'delete')).toEqual([
      { bearer: [] },
      { oauth2: ['read', 'write'] },
    ]);
    expect(security(doc, '/things/{kind}/search', 'post')[1]).toEqual({
      oauth2: ['read'],
    });
    expect(asked).not.toContain('getThing');
    expect(asked).not.toContain('readme');
    expect(asked).toContain('upload');
  });

  it('writes the scheme even when no entry accepts bearer', () => {
    const doc = buildOpenApiDocument(
      defineCatalog(catalog.entries.filter((e) => e.name === 'readme')),
      info,
      { oauth2 },
    );
    expect(Object.keys(schemes(doc))).toEqual(['oauth2']);
  });

  it.each(['bearer', 'header_x_api_key', 'query_key'])(
    'throws when the name %s is already a scheme of the catalog',
    (name) => {
      expect(() => build({ ...oauth2, name })).toThrow(
        `OpenAPI oauth2 scheme name "${name}" is already a security scheme of the catalog`,
      );
    },
  );

  it('throws when scopesOf gives a scope not in scopes, naming the entry', () => {
    expect(() =>
      build({
        ...oauth2,
        scopesOf: (entry) => (entry.name === 'upload' ? ['admin'] : []),
      }),
    ).toThrow(
      'OpenAPI oauth2 scopesOf gave entry "upload" scope "admin", which is not in scopes.',
    );
    expect(() => build({ ...oauth2, scopesOf: () => ['toString'] })).toThrow(
      'scope "toString"',
    );
  });
});

describe('writeOpenApiDocument and checkOpenApiDrift with oauth2', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jeeves-openapi-oauth2-'));
  const options = { oauth2 };

  it('writes the option into the file, and drift-checks with it', () => {
    const file = join(dir, 'openapi.json');
    writeOpenApiDocument(catalog, info, file, options);

    expect(readFileSync(file, 'utf8')).toBe(
      JSON.stringify(build(), null, 2) + '\n',
    );
    expect(checkOpenApiDrift(catalog, info, file, options)).toEqual({
      ok: true,
    });
    const without = checkOpenApiDrift(catalog, info, file);
    expect(without.ok).toBe(false);
    expect(without.diff).toContain('"oauth2"');
  });

  it('throws from both when the option does not fit the catalog', () => {
    const bad = { oauth2: { ...oauth2, name: 'bearer' } };
    const file = join(dir, 'bad.json');
    expect(() => {
      writeOpenApiDocument(catalog, info, file, bad);
    }).toThrow('already a security scheme');
    expect(() => checkOpenApiDrift(catalog, info, file, bad)).toThrow(
      'already a security scheme',
    );
  });
});
