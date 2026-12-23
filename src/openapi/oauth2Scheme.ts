/**
 * The optional OAuth 2.0 security scheme of a catalog's OpenAPI document (spec
 * 5.6, 0.14.0): checks the option, builds the scheme and each entry's extra
 * alternative. Pure.
 *
 * @remarks
 * The scheme describes an authorization-code flow whose access tokens the
 * component accepts as bearer credentials. It adds nothing to the catalog:
 * an OAuth access token is still sent as `Authorization: Bearer`.
 *
 * @module
 */

import type { Catalog, CatalogEntry } from '../catalog/types.js';

/** The `oauth2` option: an OAuth 2.0 authorization-code flow. */
export interface OpenApiOAuth2Options {
  /** The `components.securitySchemes` key; default `oauth2`. */
  name?: string;
  /** The scheme's description. */
  description?: string;
  /** Authorization endpoint; may be relative to the server URL. */
  authorizationUrl: string;
  /** Token endpoint; may be relative to the server URL. */
  tokenUrl: string;
  /** Refresh endpoint, when it differs from `tokenUrl`; may be relative. */
  refreshUrl?: string;
  /** Every scope the flow grants, with its description. */
  scopes: Record<string, string>;
  /**
   * The scopes an entry needs, offered on each entry that accepts a bearer
   * credential; default none. Each must be a key of `scopes`.
   */
  scopesOf?: (entry: CatalogEntry) => string[];
}

/** Options for {@link buildOpenApiDocument}. */
export interface OpenApiOptions {
  /**
   * An OAuth 2.0 scheme, written last in `components.securitySchemes` and
   * offered after `bearer` on every entry that accepts a bearer credential.
   */
  oauth2?: OpenApiOAuth2Options;
}

/**
 * The OAuth 2.0 security scheme object. The extension index signature makes
 * it fit zod-openapi's security scheme type.
 */
export interface OAuth2SchemeObject {
  /** Specification extensions, as every OpenAPI object allows. */
  [extension: `x-${string}`]: unknown;
  type: 'oauth2';
  description?: string;
  flows: {
    authorizationCode: {
      authorizationUrl: string;
      tokenUrl: string;
      refreshUrl?: string;
      scopes: Record<string, string>;
    };
  };
}

/** The scheme, checked against a catalog, ready to write. */
export interface PreparedOAuth2 {
  /** Its `components.securitySchemes` key. */
  name: string;
  /** Its scheme object. */
  scheme: OAuth2SchemeObject;
  /**
   * Each bearer entry's extra `security` alternative (`{ [name]: scopes }`),
   * by entry name.
   */
  alternatives: Map<string, Record<string, string[]>>;
}

/** The default `components.securitySchemes` key. */
const DEFAULT_NAME = 'oauth2';

/**
 * Whether an entry accepts a bearer credential.
 *
 * @param entry - Catalog entry.
 * @returns True when its schemes include `{ in: 'bearer' }`.
 */
function acceptsBearer(entry: CatalogEntry): boolean {
  return (
    entry.auth !== 'none' && entry.auth.schemes.some((s) => s.in === 'bearer')
  );
}

/**
 * Check the option against a catalog and build what the document needs.
 *
 * @param catalog - The catalog.
 * @param oauth2 - The option.
 * @param schemeKeys - The keys the entries' own schemes produce.
 * @returns The prepared scheme.
 * @throws Error when `name` equals one of `schemeKeys`, or `scopesOf`
 *   returns a scope that is not a key of `scopes`.
 */
export function prepareOAuth2(
  catalog: Catalog,
  oauth2: OpenApiOAuth2Options,
  schemeKeys: ReadonlySet<string>,
): PreparedOAuth2 {
  const {
    name = DEFAULT_NAME,
    description,
    authorizationUrl,
    tokenUrl,
    refreshUrl,
    scopes,
    scopesOf = () => [],
  } = oauth2;
  if (schemeKeys.has(name))
    throw new Error(
      `OpenAPI oauth2 scheme name "${name}" is already a security scheme of the catalog; choose another name.`,
    );
  const alternatives = new Map<string, Record<string, string[]>>();
  for (const entry of catalog.entries) {
    if (!acceptsBearer(entry)) continue;
    const granted = scopesOf(entry);
    const unknown = granted.find((scope) => !Object.hasOwn(scopes, scope));
    if (unknown !== undefined)
      throw new Error(
        `OpenAPI oauth2 scopesOf gave entry "${entry.name}" scope "${unknown}", which is not in scopes.`,
      );
    alternatives.set(entry.name, { [name]: granted });
  }
  return {
    name,
    scheme: {
      type: 'oauth2',
      ...(description !== undefined ? { description } : {}),
      flows: {
        authorizationCode: {
          authorizationUrl,
          tokenUrl,
          ...(refreshUrl !== undefined ? { refreshUrl } : {}),
          scopes,
        },
      },
    },
    alternatives,
  };
}
