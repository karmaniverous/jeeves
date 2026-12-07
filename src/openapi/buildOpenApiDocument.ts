/**
 * OpenAPI 3.1 document building from a catalog (spec 5.6).
 *
 * @module
 */

import {
  createDocument,
  type ZodOpenApiContentObject,
  type ZodOpenApiObject,
  type ZodOpenApiOperationObject,
  type ZodOpenApiPathsObject,
} from 'zod-openapi';

import { errorBodySchema } from '../catalog/errorBody.js';
import {
  isJsonContentType,
  isTextContentType,
  PATH_PARAM,
} from '../catalog/schemaHelpers.js';
import type { AuthScheme, Catalog, CatalogEntry } from '../catalog/types.js';
import {
  type OAuth2SchemeObject,
  type OpenApiOptions,
  type PreparedOAuth2,
  prepareOAuth2,
} from './oauth2Scheme.js';

/** Document `info`. */
export interface OpenApiInfo {
  /** API title. */
  title: string;
  /** API version (normally the component's package version). */
  version: string;
  /** Optional description. */
  description?: string;
}

/** A generated OpenAPI 3.1 document. */
export type OpenApiDocument = ReturnType<typeof createDocument>;

/** Security scheme objects, as written to `components.securitySchemes`. */
type SecuritySchemeObject =
  | { type: 'http'; scheme: 'bearer' }
  | { type: 'apiKey'; in: 'header' | 'query' | 'cookie'; name: string }
  | OAuth2SchemeObject;

/**
 * The `components.securitySchemes` key for a scheme: `bearer`, or
 * `<in>_<name>` with non-identifier characters replaced by `_`.
 *
 * @param scheme - Credential scheme.
 * @returns Its key.
 */
export function securitySchemeKey(scheme: AuthScheme): string {
  return scheme.in === 'bearer'
    ? 'bearer'
    : `${scheme.in}_${scheme.name.replace(/[^A-Za-z0-9_]/g, '_')}`;
}

/**
 * The security scheme object for a scheme.
 *
 * @param scheme - Credential scheme.
 * @returns The OpenAPI security scheme.
 */
function securitySchemeObject(scheme: AuthScheme): SecuritySchemeObject {
  return scheme.in === 'bearer'
    ? { type: 'http', scheme: 'bearer' }
    : { type: 'apiKey', in: scheme.in, name: scheme.name };
}

/**
 * The operation `security` for an entry: none for `'none'`, otherwise one
 * alternative per scheme, with the OAuth 2.0 scheme (when given) right after
 * `bearer`.
 *
 * @param entry - Catalog entry.
 * @param oauth2 - The prepared OAuth 2.0 scheme, if any.
 * @returns Security requirements.
 */
function securityOf(
  entry: CatalogEntry,
  oauth2: PreparedOAuth2 | undefined,
): Record<string, string[]>[] {
  if (entry.auth === 'none') return [];
  return entry.auth.schemes.flatMap((scheme) => {
    const alternative = { [securitySchemeKey(scheme)]: [] };
    const scopes =
      scheme.in === 'bearer' ? oauth2?.scopes.get(entry.name) : undefined;
    return oauth2 && scopes
      ? [alternative, { [oauth2.name]: scopes }]
      : [alternative];
  });
}

/**
 * Fastify path to OpenAPI path: `:id` becomes `{id}`, `*` becomes `{*}`.
 *
 * @param path - Fastify route path.
 * @returns OpenAPI path template.
 */
export function toOpenApiPath(path: string): string {
  return path.replace(PATH_PARAM, '{$1}').replace('*', '{*}');
}

/**
 * The success response content for an entry.
 *
 * @param entry - Catalog entry.
 * @returns The `content` map.
 */
function successContent(entry: CatalogEntry): ZodOpenApiContentObject {
  if (isJsonContentType(entry.contentType))
    return {
      [entry.contentType ?? 'application/json']: { schema: entry.response },
    };
  const contentType = entry.contentType as string;
  return {
    [contentType]: {
      schema: isTextContentType(contentType)
        ? { type: 'string' }
        : { type: 'string', format: 'binary' },
    },
  };
}

/**
 * One operation per entry.
 *
 * @param entry - Catalog entry.
 * @param oauth2 - The prepared OAuth 2.0 scheme, if any.
 * @returns The operation.
 */
function operationOf(
  entry: CatalogEntry,
  oauth2: PreparedOAuth2 | undefined,
): ZodOpenApiOperationObject {
  const operation: ZodOpenApiOperationObject & {
    'x-jeeves-insider-only'?: true;
  } = {
    operationId: entry.name,
    description: entry.description,
    security: securityOf(entry, oauth2),
    responses: {
      200: { description: 'Success', content: successContent(entry) },
      default: {
        description: 'Error',
        content: { 'application/json': { schema: errorBodySchema } },
      },
    },
  };
  if (entry.params || entry.query)
    operation.requestParams = {
      ...(entry.params ? { path: entry.params } : {}),
      ...(entry.query ? { query: entry.query } : {}),
    };
  if (entry.requestContentType)
    // Binary request body (spec 5.8): always required, OpenAPI's
    // `format: binary` for raw bytes.
    operation.requestBody = {
      required: true,
      content: {
        [entry.requestContentType]: {
          schema: { type: 'string', format: 'binary' },
        },
      },
    };
  else if (entry.body)
    operation.requestBody = {
      content: { 'application/json': { schema: entry.body } },
    };
  if (entry.auth !== 'none' && entry.auth.insiderOnly)
    operation['x-jeeves-insider-only'] = true;
  return operation;
}

/**
 * Build the OpenAPI 3.1 document for a catalog.
 *
 * @remarks
 * Request parameters and bodies are converted in input mode (the wire
 * shape) and responses in output mode; non-JSON responses are written as
 * binary or text content directly. Every operation has a default error
 * response referencing the shared `ErrorBody` component. With
 * `options.oauth2`, an OAuth 2.0 authorization-code scheme is written last
 * in `components.securitySchemes` and offered right after `bearer` on every
 * entry that accepts a bearer credential, with `scopesOf(entry)`.
 *
 * @param catalog - The catalog.
 * @param info - Document `info`.
 * @param options - Optional additions; without them the document is the
 *   same as 0.13.0's.
 * @returns The document.
 * @throws Error when the `oauth2` name is already one of the catalog's
 *   scheme keys, or `scopesOf` gives a scope that is not in `scopes`.
 */
export function buildOpenApiDocument(
  catalog: Catalog,
  info: OpenApiInfo,
  options: OpenApiOptions = {},
): OpenApiDocument {
  const securitySchemes: Record<string, SecuritySchemeObject> = {};
  for (const entry of catalog.entries)
    if (entry.auth !== 'none')
      for (const scheme of entry.auth.schemes)
        securitySchemes[securitySchemeKey(scheme)] =
          securitySchemeObject(scheme);
  const oauth2 = options.oauth2
    ? prepareOAuth2(
        catalog,
        options.oauth2,
        new Set(Object.keys(securitySchemes)),
      )
    : undefined;
  // Last, after the entries' own schemes, so the bytes depend only on inputs.
  if (oauth2) securitySchemes[oauth2.name] = oauth2.scheme;
  const paths: ZodOpenApiPathsObject = {};
  for (const entry of catalog.entries) {
    const path = toOpenApiPath(entry.path);
    paths[path] = {
      ...paths[path],
      [entry.method.toLowerCase()]: operationOf(entry, oauth2),
    };
  }
  const document: ZodOpenApiObject = {
    openapi: '3.1.0',
    info: { ...info },
    paths,
    components: {
      schemas: { ErrorBody: errorBodySchema },
      // zod-openapi drops an empty securitySchemes map.
      securitySchemes,
    },
  };
  return createDocument(document);
}
