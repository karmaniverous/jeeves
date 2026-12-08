/**
 * `@karmaniverous/jeeves/catalog` entry point (spec 5.1).
 *
 * @remarks
 * Endpoint catalog model, request building, transports, the typed client and
 * the shared tool definition and settings. Depends only on `zod`, so SDK and
 * plugin packages can import it without Fastify.
 *
 * @packageDocumentation
 */

export {
  buildCatalogRequest,
  type CatalogInput,
  type CatalogRequest,
  type SlotInput,
} from './buildCatalogRequest.js';
export {
  type CatalogToolAnnotations,
  type CatalogToolDefinition,
  catalogToolDefinition,
  type CatalogToolOptions,
  toolInputToRequest,
  toolResultFromResponse,
  toToolName,
} from './catalogTool.js';
export {
  attachCredential,
  type ClientAuth,
  type Credential,
  credentialOf,
  type Secret,
} from './clientAuth.js';
export {
  CatalogClientError,
  type CatalogClientErrorDetails,
} from './clientError.js';
export {
  type CatalogClient,
  type CatalogClientOptions,
  type ClientResponse,
  createCatalogClient,
} from './createCatalogClient.js';
export { CatalogDefinitionError, defineCatalog } from './defineCatalog.js';
export { type ErrorBody, errorBodySchema } from './errorBody.js';
export {
  type CatalogResponse,
  type CatalogTransport,
  httpTransport,
  type HttpTransportOptions,
} from './httpTransport.js';
export { queryArray } from './queryArray.js';
export { standardEntries } from './standardEntries.js';
export {
  applyToolPresets,
  type CatalogToolPresets,
  type CatalogToolSettings,
  catalogToolSettingsSchema,
} from './toolSettings.js';
export type {
  AuthScheme,
  AuthSpec,
  Catalog,
  CatalogEntry,
  EntryKind,
  HasRawBody,
  IsJsonEntry,
} from './types.js';
