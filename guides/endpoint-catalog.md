---
title: Adopting the Endpoint Catalog
---

# Adopting the Endpoint Catalog

From 0.8.0 a component can describe its HTTP API once, as a **catalog**, and get from it:

- service routes with request validation and checked responses (`@karmaniverous/jeeves/fastify`);
- an OpenAPI 3.1 document with a drift check (`@karmaniverous/jeeves/openapi`);
- a typed client (`@karmaniverous/jeeves/catalog`);
- plugin tools whose parameters and results match the routes (`createPluginToolset` from the root entry point).

Adoption is optional and per component. A component that doesn't adopt keeps working unchanged. This guide walks through adopting it, package by package, in the usual three-package layout: `core`, `service` and `openclaw`.

## 1. Dependencies

| Package | Add |
| --- | --- |
| `core` | `@karmaniverous/jeeves` (already there), `zod` `^4.6`; `zod-openapi` `^6` as a dev dependency (writes `openapi.json`) |
| `service` | `fastify` `^5` (your app) |
| `openclaw` | nothing new |
| `service`, for `/mcp` | `@modelcontextprotocol/server` `^2.4` (optional peer of `/mcp`) |

`fastify` and `zod-openapi` are optional peers of `@karmaniverous/jeeves`: `/fastify` needs `fastify` (types; your app's own instance does the work) and `/openapi` needs `zod-openapi`. The root and `/catalog` need neither, so an SDK built on `createCatalogClient` stays light. Core validates requests itself; you don't need `fastify-type-provider-zod` unless the service uses it for its own routes outside the catalog.

Use one copy of Zod: catalog schemas are built with your `zod` and core reads them, so declare `zod` as `^4.6` wherever you declare it, and check `npm ls zod` shows a single version.

## 2. Define the catalog in `core`

```ts
import {
  defineCatalog,
  queryArray,
  standardEntries,
} from '@karmaniverous/jeeves/catalog';
import { z } from 'zod';

const bearer = { schemes: [{ in: 'bearer' }] } as const;

export const catalog = defineCatalog([
  ...standardEntries('acme', {
    auth: { config: bearer },
    healthSchema: z.looseObject({ indexed: z.number() }),
  }),
  {
    name: 'search',
    method: 'POST',
    path: '/search',
    description: 'Search the archive.',
    body: z.object({ query: z.string(), limit: z.number().optional() }),
    response: z.object({ hits: z.array(z.string()) }),
    auth: bearer,
    kind: 'read',
  },
  {
    name: 'listTags',
    method: 'GET',
    path: '/tags',
    description: 'List tags, optionally filtered.',
    query: z.object({ prefix: queryArray(z.string()).optional() }),
    response: z.object({ tags: z.array(z.string()) }),
    auth: 'none',
    kind: 'read',
  },
]);
```

Each entry has a camelCase `name`, a `method` (`GET`, `POST`, `PUT`, `PATCH` or `DELETE`; by default Fastify answers `HEAD` for every `GET` route), a Fastify-syntax `path` (`:param`, or `*` for the rest of the path), a `description`, optional `params`/`query`/`body` Zod objects, a `response` schema, an `auth` description and a `kind` (`read`, `write` or `destructive`). Non-JSON entries set `contentType` and respond with `z.instanceof(Uint8Array)` or `z.string()`. A content type's media type is lowercase (parameters such as `charset=UTF-8` may not be), and it contains `json`, in lowercase, exactly when it is JSON: a `json` subtype or a `+json` suffix, such as `application/json`, `application/problem+json` or `application/json-seq`.

`defineCatalog` checks the rules MCP and the tools rely on, and throws `CatalogDefinitionError` listing every violation:

- names are camelCase and unique; `method` + `path` pairs are unique, ignoring parameter names (`GET /a/:x` and `GET /a/:y` are the same route);
- `params` keys equal the path's parameters; no field appears in more than one of `params`, `query` and `body`;
- query fields are strings, string enums or literals, `z.coerce.*`, `z.stringbool()` or `queryArray(item)`, because Fastify delivers query values as strings and a single repeated key as a string, not an array;
- every schema converts to JSON Schema. Use codecs (`z.codec`) in request schemas rather than `z.transform` (which doesn't convert) or `z.preprocess` (which misdescribes the wire shape).

**Standard entries.** `standardEntries(name, { auth: { config, status? }, healthSchema? })` describes the `status`, `config` and `configApply` routes every component already has, with the component's name in their descriptions. Remove your own entries for those routes: a duplicate name or route is rejected. `auth.config` is required: say how your `/config` routes are protected today. `status` defaults to `'none'`.

**`auth` describes; you enforce.** An entry's `auth` lists the credentials the route accepts (`bearer`, or a named `header`, `query` or `cookie`; `insiderOnly` for jeeves-server). It feeds the OpenAPI security schemes and tells the client and tools which credential to attach. It doesn't protect the route: your own auth hook still does.

## 3. Rules and skill in `core`

Export the always-on rules text and the skill from `core` as well, and put them on the descriptor:

```ts
export const descriptor = jeevesComponentDescriptorSchema.parse({
  // ...name, version, ports, configSchema, etc.
  promptRules, // always-on rules text
  skill, // contents of SKILL.md
});
```

Core registers neither. The plugin passes `promptRules` to `registerPromptContext`, and the plugin's build writes `skill` as `SKILL.md` into the folder its `openclaw.plugin.json` lists under `skills` (for the watcher, `dist/skills/jeeves-watcher`). Keeping both in `core` lets the plugin and the service reach them without resolving paths into another package.

## 4. OpenAPI document and drift check in `core`

Commit the generated document, rewrite it from a build script, and fail a test when it drifts:

```ts
// scripts/write-openapi.ts
import { writeOpenApiDocument } from '@karmaniverous/jeeves/openapi';

import { catalog } from '../src/catalog.js';

writeOpenApiDocument(
  catalog,
  { title: 'acme', version: '1.0.0' },
  'openapi.json',
);
```

```ts
// src/openapi.test.ts
import { checkOpenApiDrift } from '@karmaniverous/jeeves/openapi';
import { expect, it } from 'vitest';

import { catalog } from './catalog.js';

it('openapi.json matches the catalog', () => {
  const result = checkOpenApiDrift(
    catalog,
    { title: 'acme', version: '1.0.0' },
    'openapi.json',
  );
  expect(result.diff).toBeUndefined();
  expect(result.ok).toBe(true);
});
```

Neither needs Fastify. `buildOpenApiDocument` returns the document if you want it in memory.

**OAuth 2.0** (from 0.14.0). If your bearer entries also accept OAuth access tokens, say where those tokens come from with the `oauth2` option. Pass the same options to the writer and to the drift check, or the check reports drift:

```ts
// src/openApiOptions.ts
import type { OpenApiOptions } from '@karmaniverous/jeeves/openapi';

export const openApiOptions: OpenApiOptions = {
  oauth2: {
    description: 'Only where the authorization server is enabled.',
    authorizationUrl: '/oauth2/authorize',
    tokenUrl: '/oauth2/token',
    scopes: { read: 'Read files.', write: 'Change files.' },
    scopesOf: (entry) => (entry.kind === 'read' ? ['read'] : ['write']),
  },
};
```

Then pass it as the last argument in both files above: `writeOpenApiDocument(catalog, info, 'openapi.json', openApiOptions)` and `checkOpenApiDrift(catalog, info, 'openapi.json', openApiOptions)`.

- The document gains an `oauth2` scheme with an `authorizationCode` flow, written last in `components.securitySchemes` (under `name`, default `oauth2`), even if no entry accepts `bearer`.
- Every entry whose `auth.schemes` includes `{ in: 'bearer' }` offers it as one more alternative, right after `bearer`, with the scopes `scopesOf(entry)` returns (default none). Other entries are unchanged.
- Both are checked when the document is built, and the writer and the drift check throw: a `name` that is already one of the catalog's scheme keys (`bearer`, or an `apiKey` key such as `header_x_api_key`), and a scope from `scopesOf` that is not a key of `scopes`.
- The URLs may be relative. OpenAPI 3.1 resolves them against the server URL (the document declares no `servers`, so `/`), so a document written at build time fits every host. Tools differ, though: some UIs and code generators resolve a relative OAuth URL against the document's own URL, or not at all. For a document published apart from the server, use absolute URLs.
- Nothing else changes: the catalog's `AuthScheme`, `clientAuth` and the catalog client are as before, and an OAuth access token is sent as a bearer credential. Without the option the document is byte for byte what 0.13.0 wrote.

## 5. Routes in `service`

```ts
import {
  registerCatalogRoutes,
  registerOpenApiRoute,
  standardHandlers,
} from '@karmaniverous/jeeves/fastify';

// 1. Your auth hook first, on the root app, exempting /openapi.json.
app.addHook('onRequest', authHook);

// 2. Then the catalog routes.
await registerCatalogRoutes(app, catalog, {
  // Second argument, optional: `{ logger }`, where status and config apply
  // log their errors (default: the request's Fastify logger).
  ...standardHandlers({
    status: createStatusHandler({/* ... */}),
    config: createConfigQueryHandler(() => getConfig(), { redact }),
    configApply: createConfigApplyHandler(descriptor, undefined, { redact }),
  }),
  search: async ({ body }) => ({ status: 200, body: await search(body) }),
  listTags: async ({ query }) => ({
    status: 200,
    body: { tags: await tags(query.prefix ?? []) },
  }),
});

// 3. The committed document, unauthenticated.
registerOpenApiRoute(app, openApiDocument);
```

- **Handlers** get `{ params, query, body }` (parsed by the catalog schemas) and the Fastify request, and return `{ status, body, headers? }`. A missing or extra handler is a type error. Errors return a 4xx/5xx status with a `{ message, code? }` body, or throw (see [Errors](#errors)).
- **Auth hook order.** The routes are registered in an encapsulated Fastify plugin, so add your auth hook to the root app **before** `registerCatalogRoutes`. Test it: each protected entry without credentials gets 401; each `'none'` entry doesn't.
- **Invalid requests** get Fastify's own 400: `code: 'FST_ERR_VALIDATION'` and a `message` such as `body/name Too small: expected string to have >=1 characters`.
- **Responses are checked** against the entry's `response` schema (and the error schema for 4xx/5xx). With `responseValidation: 'strict'`, the default, a mismatch is logged at `error` and replaced with a 500 whose `code` is `JEEVES_RESPONSE_VALIDATION`. Zod also drops object keys a schema doesn't name, so **name every field, or use `z.looseObject`**. Mismatches are logged through Fastify's logger; if your app runs Fastify with `logger: false` and logs elsewhere, pass `logger` (anything with pino-style `warn(details, message)` and `error(details, message)`). While migrating, pass `responseValidation: 'log'`: a mismatch is logged at `warn` and the handler's body is sent unchanged. Add a test that each serialised response equals the handler's body, then switch to `'strict'`.
- **Registration errors** (for example a route your app already declared) reject the `registerCatalogRoutes` promise.
- **Secrets in `/config`.** `redact` (from 0.13.0) is `{ paths, marker? }`, for example `{ paths: ['keys.*.key', 'api.apiKey'] }`: dot paths, `*` for one segment (object keys and array indices). `GET /config` redacts the whole config with `redactConfig` **before** applying `?path=`, so no JSONPath reaches a secret, and `config/apply` redacts the config it returns. The marker is `REDACTED` (`'[REDACTED]'`) unless you set one. With `redact`, an apply whose patch carries the marker at a redacted path (a GET, edit, `replace: true` round trip) is refused with `400` `JEEVES_CONFIG_REDACTED_WRITE`, naming each path; nothing is written. Fields a consumer slice lists in `consumers.<id>.$secrets` are always redacted, with or without the option, and an apply that writes the marker back at one is refused, also with or without the option. Without the option and with no consumer secrets, both handlers answer exactly as before. An allow-list projection (as jeeves-watcher's) can stay: it is stricter than redaction.

### Errors

Every non-2xx response from a catalog route is exactly Fastify's default error body, nothing more:

```json
{
  "statusCode": 409,
  "code": "RUNNER_JOB_EXISTS",
  "error": "Conflict",
  "message": "Job j1 already exists"
}
```

| Field | Meaning |
| --- | --- |
| `statusCode` | The HTTP status. |
| `code` | Machine-readable code: Fastify's own (`FST_ERR_*`) or your service's. Present on Fastify's 4xx errors, on every `defineError` error and on error results sent with one; absent otherwise (any other thrown error, whatever its own `code`, Fastify's unknown-route 404, an error sent without one). Clients must tolerate its absence. |
| `error` | The standard status text (`Bad Request`, `Conflict`, ...). |
| `message` | Human-readable. A `defineError` error's and an error result's is the one you wrote, on a 4xx or a 5xx, so write it for the caller and keep internals (paths, hosts, stack text) out of it. Any other thrown error's (an unexpected crash, a library error) is the generic `SERVER_ERROR_MESSAGE`; its cause is logged, never sent. |

- **Define every error the caller should see with `defineError`**, exported from `/fastify`, with an upper-case code in Fastify's style:

  ```ts
  import { defineError } from '@karmaniverous/jeeves/fastify';

  const JobExists = defineError(
    'RUNNER_JOB_EXISTS',
    'Job %s already exists',
    409,
  );
  throw new JobExists(id);

  const ScanInProgress = defineError(
    'WATCHER_SCAN_IN_PROGRESS',
    'A scan is in progress; retry when it finishes',
    503,
  );
  throw Object.assign(new ScanInProgress(), {
    headers: { 'retry-after': '30' },
  });
  ```

  `defineError(code, message, status, options?)` is `@fastify/error`'s `createError` (same `%s` message template, same class, callable with or without `new`; `options` takes `base`, a built-in or your own `Error` subclass, and `captureStackTrace`) with one addition: it brands the class as deliberate. `status` is any integer from 400 to 599 (`HttpErrorStatus`; 402 and 418 included); anything else throws a `RangeError` when the class is defined. A subclass of a `defineError` class is trusted too; an error that merely wraps one (as its `cause`, or in an `AggregateError`) is not. Or return `{ status: 409, body: { message, code } }` from the handler; the route adds `statusCode` and `error`.

- **Why trust is declared, not inferred.** Core can't tell a library's error from yours by its properties: undici's `ResponseStatusCodeError`, Elasticsearch's `ResponseError`, the AWS SDK and every `@fastify/error`-based plugin set their own `statusCode` and `code`, and their messages and `headers` carry upstream hosts, ARNs, index names and cookies. So only an error whose class you defined with `defineError` is sent as written. The brand is a `Symbol.for` key, so it survives two copies of core in one process (a service and a library pinned to different versions).

- **Clients branch on `code`**, never on `message`.
- **The catalog scope answers every thrown error itself**, by one rule:
  - **A `defineError` error** keeps its status (its `statusCode`, 400 to 599; anything else is 500), its `code` and its `message`, on a 4xx or a 5xx, so a 503 such as `WATCHER_SCAN_IN_PROGRESS` tells the caller what to do. Of its `headers`, only `Retry-After`, `WWW-Authenticate` and `Allow` (any case) are applied; `set-cookie` and the rest are dropped. Values must be strings, numbers or string arrays, and a value Node would reject (a CRLF, say) is skipped and logged at `debug`.
  - **Fastify's own 4xx errors** (`FST_ERR_VALIDATION`, `FST_ERR_CTP_INVALID_JSON_BODY`, `FST_ERR_CTP_BODY_TOO_LARGE`, `FST_ERR_CTP_INVALID_MEDIA_TYPE`, ...) keep their status, `code` and `message` the same way. They are recognised by Fastify's naming convention: any 4xx whose `code` begins `FST_ERR_` is trusted, whoever made it (core can't check without loading `fastify`). Fastify's 5xx errors are internal and masked.
  - **Every other thrown error** is masked: `500`, `SERVER_ERROR_MESSAGE`, no `code` and none of its headers, whatever it carries. That covers a plain `Error`, a crash such as `ENOENT`, a plain `createError` error (even a 409), `http-errors` (any status, any `expose`), axios's and Qdrant's `status`-only errors, undici's errors (their upstream `set-cookie` included), and AWS SDK and Elasticsearch errors. **Catch library errors at the service boundary and throw a `defineError` error** when the caller should learn more than "500".
  - **Fastify plugins that throw their own errors are not trusted either**: `@fastify/rate-limit` (its 429, or 403 when banned), `@fastify/static` (403, and the 412/416 errors it forwards), `@fastify/multipart` (413 limits), `@fastify/jwt` (401s) and `@fastify/sensible`'s `httpErrors` all become masked, error-logged 500s. Their hooks run before your handler, so you can't catch them at the service boundary: map them where the plugin lets you. For rate-limit, return a `defineError` instance from `errorResponseBuilder`; the plugin throws it as is, and the `Retry-After` and `x-ratelimit-*` headers it set on the reply stay:

    ```ts
    const RateLimited = defineError(
      'RATE_LIMITED',
      'Rate limit exceeded, retry in %s',
      429,
    );
    const Banned = defineError(
      'RATE_LIMIT_BANNED',
      'Too many requests; access is suspended',
      403,
    );

    await app.register(rateLimit, {
      errorResponseBuilder: (_request, context) =>
        context.ban ? new Banned() : new RateLimited(context.after),
    });
    ```

    For plugins without such a hook, wrap the call that throws (a `preHandler` that calls `request.jwtVerify()` and rethrows a `defineError` 401, say), or send an `errorBody(...)` from your own hook.

  Every 5xx is logged with the error (through `logger`, else Fastify's logger): as `Error reply` when its message is sent, `Error reply masked` when it is not. 4xx errors are not logged. Raw text, a stream, a web `Response` or no body under a 5xx, and the response-mismatch 500 (`JEEVES_RESPONSE_VALIDATION`), also get `SERVER_ERROR_MESSAGE`. Set the status on the error, not the reply: `reply.code(401)` followed by a throw is answered by the error alone. Your app's own error handler is not consulted for catalog routes. `registerErrorHandlers(app, { logger? })` gives your other routes the same handling, and so applies this rule to every plugin's errors on the app.

  One case is outside every error handler: when a hook (`onSend`, `preSerialization`) throws again while an error reply is being sent, Fastify gives up and serializes that hook's error itself. First, Fastify's own default error handler applies that error's status and `headers` to the reply; then it falls back to the route's serializer. On catalog routes the error serializer sends only bodies core built, so the body is the masked standard body for that status (a 4xx gets its status text, a 5xx `SERVER_ERROR_MESSAGE`, no `code`), logged as `Error reply masked (a hook failed while it was sent)` (Fastify makes two fallback passes, so an always-failing hook logs it twice). Core masks only the body: the status and headers are the hook error's, catalog routes included. Other routes, covered only by `registerErrorHandlers`, can't be protected from this fallback at all: the hook error's own `message`, `code`, status and headers go out as is. So hooks must not throw errors carrying headers or internal statuses (an HTTP client's response error with the upstream's `set-cookie`, say), and keep hooks that can fail (signing, auditing, transforming payloads) from throwing on error replies.

- **What you write yourself is sent as written.** A handler error result (`{ status, body: { message, code? }, headers? }`) and an `errorBody(...)` a hook sends keep their status, `code` and `message`, a 5xx included. An error result's `headers` are applied (string, number or string-array values; body headers such as `content-type` and names or values Node would reject are skipped), and headers a hook has already set on the reply are never filtered.
- **Error replies on catalog routes are rebuilt from the reply status**: a handler result, the scope's error handler, or a reply one of your hooks sends (root `onRequest`, `preHandler`, ...). Routes outside the catalog scope, siblings in the same plugin included, are never touched. `statusCode` and `error` come from the status, a string `code` and the `message` are kept (a 5xx's too: the body is deliberate), other fields are dropped, and a 5xx is logged, in `'strict'` and `'log'` mode alike. So send `errorBody(status, message, code?)` (exported from `/fastify`), or throw a `defineError` error. A body without a string `message` (0.9's `{ error: 'Unauthorized' }`) is not repaired: in `'strict'` mode it becomes the mismatch 500 (issues logged); in `'log'` mode it goes out with the status text as its `message` (a 5xx with the generic one) and a warning is logged. A string or bytes sent with a JSON content type (pre-serialized JSON, e.g. `JSON.stringify(errorBody(...))`) is parsed and treated exactly like the object; other text, or JSON text that doesn't parse, under an error status is replaced with the standard JSON body: a 4xx keeps the text as its `message`, a 5xx is masked and its text logged. A stream, a web `Response` whose own status is an error, or no body gets the standard body with the status text (a 5xx the generic message); the stream or the `Response` body is cancelled unread. This applies to every entry, JSON or not. Your root `onSend` hooks run before the scope's, so one that transforms payloads (`@fastify/compress`, say) sees the unreplaced body; register such plugins inside your own non-catalog scope.
- **Core's codes:** `FST_ERR_VALIDATION` (Fastify's, invalid request), `JEEVES_RESPONSE_VALIDATION` (response mismatch), `JEEVES_CONFIG_INVALID` (`/config/apply` patch fails the config schema; the issues are in `message`), `JEEVES_CONFIG_READ_FAILED` (500, `The config file could not be read.`), `JEEVES_CONFIG_WRITE_FAILED` (500, `The config file could not be written.`), `JEEVES_CONFIG_QUERY_INVALID` (`/config` JSONPath invalid). Config apply's 500s name neither the file nor the OS error. When `onConfigApply` throws, the file is written, so the reply is `200 { applied: true, warning, config }` with `warning` `The config was written but could not be applied.` When `getHealth` throws, `/status` replies 200 `degraded` with `health: { error: 'The health check failed.' }`. In each case the error (and the config file path) goes to the `logger` passed to `standardHandlers(sources, { logger })`, else the request's Fastify logger, and never into the reply. **If your app runs Fastify with `logger: false`, pass the same `logger` to `standardHandlers` as to `registerCatalogRoutes`**, or these errors are dropped.

## 6. Client

```ts
import { createCatalogClient } from '@karmaniverous/jeeves/catalog';

const client = createCatalogClient(catalog, {
  baseUrl: 'http://127.0.0.1:1936',
  auth: { bearer: () => process.env.ACME_API_KEY },
});

const { hits } = await client.search({ query: 'invoices', limit: 5 });
```

One method per entry, taking the merged `params`/`query`/`body` input (optional when no field is required) and returning the parsed response. A `z.looseObject` body also sends input fields no slot names; a `z.strictObject` body rejects them before sending. Credentials attach only to entries whose `auth` lists a scheme of the same kind; a lazy secret returning `undefined` attaches nothing. Failures throw `CatalogClientError`: `status` 0 with `issues` for invalid input, the HTTP status, parsed error `body` and its `code` for non-2xx (the error's `message` is the body's `message`, or its `error` when that is empty; a body that isn't Fastify's is kept as `message`), `status` 0 with `cause` for network errors, timeouts (including while the body is arriving), malformed JSON and a failing credential resolver. An error built from a response (non-2xx, or a 2xx body that fails its schema) also carries the response `headers` and `retryAfterMs`, parsed from `Retry-After` (seconds or an HTTP date; absent when missing or unparseable), so an SDK can back off on a 429 or 503. It isn't capped: cap it before passing it to `setTimeout`, which fires delays above about 24.8 days after 1 ms.

### The service CLI

```ts
const program = createServiceCli(descriptor, { catalog });
```

From 0.13.0, with `catalog` the service CLI's `status`, `config` and `config apply` call the service through this client at `http://127.0.0.1:<port>`, using the standard entries (`status`, `config`, `configApply`; creation throws if one is missing). Each command takes `--api-key <key>`, falling back to `JEEVES_<NAME>_API_KEY` (the component name upper-cased, other characters as `_`, e.g. `JEEVES_WATCHER_API_KEY`), only when **its own** entry declares a `bearer`, `header` or `query` scheme: with `standardEntries`' usual `auth: 'none'` on `status`, `status` takes no key. The key goes where the entry declares it, never as a cookie. A refused call exits 1 with `HTTP <status> <code>: <message>`; no output contains the key. `--file`/stdin and `--replace` are unchanged. Each command prints the entry's schema-parsed response: `status` keeps `name`, `version`, `uptime`, `status` and `health` and drops other top-level keys (put a component's own fields in `health`, and make a `healthSchema` loose or name every field); the `config` and `configApply` responses are loose, so their output is unchanged. Without `catalog`, the requests and output are unchanged.

**Keeping your CLI's contract.** A component that replaced these commands to send a credential can drop its replacement and keep its flag, variable, key sources and refusal hint with the `apiKey` option (needs `catalog`; invalid options throw a `TypeError` naming the field). For example, jeeves-server's 3.16 CLI takes `--key`, `JEEVES_SERVER_KEY`, and `-c` to derive the key from a server config's `keys._plugin` seed, with a hint after a 401 or 403; it can keep all four like this (3.17 moves the plugin key into its consumer slice, so read the key from wherever your config keeps it):

```ts
import { readFileSync } from 'node:fs';

import { Option } from '@commander-js/extra-typings'; // your own dependency
import { computeInsiderKey, createServiceCli } from '@karmaniverous/jeeves';

const SOURCES = '--key, JEEVES_SERVER_KEY or -c <server config>';

const program = createServiceCli(descriptor, {
  catalog,
  apiKey: {
    flags: '--key <key>', // default '--api-key <key>'
    envVar: 'JEEVES_SERVER_KEY', // default 'JEEVES_SERVER_API_KEY'
    options: [
      new Option('-c, --config <path>', 'Read the key from this config'),
    ],
    // Called only when neither --key nor JEEVES_SERVER_KEY gives a key:
    // the config file holds a seed (a string, or { key, scopes }), and the
    // key is derived from it; a missing or blank seed gives no key.
    resolve: (opts) => {
      if (typeof opts.config !== 'string') return undefined;
      const { keys } = JSON.parse(readFileSync(opts.config, 'utf8')) as {
        keys?: Record<string, string | { key?: string }>;
      };
      const entry = keys?._plugin;
      const seed = typeof entry === 'string' ? entry : entry?.key;
      return seed?.trim() ? computeInsiderKey(seed) : undefined;
    },
    hint: (status, { keySent }) =>
      !keySent
        ? `The server needs a key: pass ${SOURCES}.`
        : status === 401
          ? `The server refused the key; check ${SOURCES}.`
          : 'This needs an unscoped (admin) key.',
  },
});
```

Each field changes only what it names. The key comes from the flag, then the variable, then `resolve` (sync or async; `undefined` or a blank string means no key, and a blank flag or variable falls through to the next source). A `resolve` that throws fails the command like a refused call: `<what failed>: <message>`, exit 1, nothing sent. `options` takes commander `Option` objects: import `Option` from `@commander-js/extra-typings` (or `commander`) and declare that package as a dependency of your service, since jeeves doesn't re-export it. The extra `options` go on each keyed command, after its own (flags that clash with `-p`, `-f` or `--replace` throw a `TypeError` at creation); put them after the subcommand (`config apply -c cfg.json`, not `config -c cfg.json apply`), as commander gives an option before a subcommand to the parent command. `hint(status, { keySent })` is printed on stderr after a 401 or 403 from a command that takes the key (never from `status` when its entry has `auth: 'none'`), below the failure line; `keySent` says whether the call carried a key, so the hint can tell "provide a key" from "the key was refused". The key is removed from every failure and hint whatever its source, and the error text stays `HTTP <status> <code>: <message>`, so only a replacement's own error wording changes. Otherwise, a component that drops its replacement renames its flag and variable and loses whatever else the replacement did: note the change in your release.

## 7. Plugin tools in `openclaw`

```ts
import { createPluginToolset } from '@karmaniverous/jeeves';

const tools = createPluginToolset(descriptor, {
  apiUrl: () => resolveApiUrl(api),
  catalog,
  tools: {
    search: { catalogMode: 'direct-only' },
    listTags: true,
  },
  auth: { bearer: () => readApiKey(api) },
  api,
});
```

- The standard tools (`acme_status`, `acme_config`, `acme_config_apply`, `acme_service`) are built from the catalog's standard entries, keep their 0.7.0 names, descriptions and results, and gain `replace` on `config_apply`.
- `tools` selects catalog entries to expose, in catalog order; unselected entries get no tool. Per entry you can override the `description`, rename fields with `inputAliases` (`{ '*': 'path' }`) and set `catalogMode: 'direct-only'` to keep a tool visible to the model when OpenClaw's Tool Search defers other tools. From 0.15.0 an entry also takes the settings `/mcp` tools take: `defaults`, `fixed` and `timeoutMs` (see [Tool settings](#tool-settings) below).
- Each tool is named `<component>_<entry name in snake_case>` (`search` → `acme_search`, `listTags` → `acme_list_tags`); there is no name override. A tool you build yourself follows the same `<component>_<action>` form. Verb-first entry names (`listJobs`, `triggerJob`) read best, since the entry name is also the SDK method, the CLI command and the OpenAPI `operationId`.
- `auth` is attached as in the client. Without a `catalog`, no credentials are sent, as in 0.7.0.
- With `api`, the descriptor's `customPluginTools(api)` are appended. Duplicate tool names throw.

Parameters are generated from the schemas, so they include keywords such as `additionalProperties: false`; the model can't pass parameters a route doesn't accept.

### Tool settings

From 0.15.0 plugin tools and `/mcp` tools take the same settings for a selected entry, `catalogToolSettingsSchema` from `/catalog` (plugin tools add `description` and `catalogMode`):

| Setting | What it does |
| --- | --- |
| `inputAliases` | Tool parameter names for entry fields, keyed by entry field (`{ id: 'jobId' }`) |
| `defaults` | Parameters sent when the caller omits them, keyed by tool parameter name. They stay in the schema, no longer required, and the caller may override them |
| `fixed` | Parameters always sent with these values. They are removed from the schema, so the caller can neither see nor override them |
| `timeoutMs` | Abort a call after this many milliseconds (a positive integer). Default 120 s; for `/mcp`, the content-level `timeoutMs` |

```ts
tools: {
  triggerJob: { inputAliases: { id: 'jobId' }, timeoutMs: 30 * 60_000 },
  listJobs: { defaults: { limit: 50 } },
},
```

The settings are checked when the tools are built: a `defaults` or `fixed` key that names no parameter, a parameter in both, or a bad `timeoutMs` throws from `createPluginToolset`, `registerMcpEndpoint`, `prepareCatalogMcpServer` and `createCatalogMcpServer`. A deprecated tool name is yours to keep, not core's: register a copy of the toolset's descriptor under the old name (`{ ...tool, name: 'acme_find', description: 'Deprecated: use acme_search. ' + tool.description }`).

### Defaulted fields

From 0.15.0 a field with a Zod `.default()` (also under `.nullable()` or `.readonly()`) is not required in a tool's schema, and a call may omit it: the tool leaves it off the request and your route, validating with the same schema, applies the default. This holds at every depth: top-level fields, nested objects, array elements, record values and discriminated-union members. Only `.optional()`, `.nullable()`, `.readonly()` and `.default()` wrappers carry it inward. It stops at anything else: a plain union, an intersection, a tuple, a lazy schema, a pipe or a codec, where the tool can't tell which shape a value has, and other wrappers such as `.prefault()`, `.nonoptional()` or `.catch()`. Objects there keep every field required, and so does any object schema you also use in one of those places. Path parameters are always required, and a `.prefault()` field stays required. Before 0.15.0 a defaulted field was listed as required, and omitting it failed the call.

## 8. MCP endpoint in `service`

```ts
const { registerMcpEndpoint } = await import('@karmaniverous/jeeves/mcp');

registerMcpEndpoint(app, {
  name: 'jeeves-acme',
  version,
  catalog,
  prefix: 'acme',
  tools: {
    search: true,
    listTags: { defaults: { prefix: [] } },
    readFile: { fixed: { raw: '1' } },
  },
  authenticate: (request) => {
    if (!isValidKey(request.headers.authorization))
      throw new AcmeUnauthorized();
  },
  instructions: promptRules,
  skill: {
    uri: 'skill://jeeves-acme/SKILL.md',
    name: 'jeeves-acme',
    text: skill,
  },
});
```

- `POST /mcp` (Streamable HTTP, stateless) serves MCP clients outside OpenClaw (Claude Code, Codex, Cursor and others); inside OpenClaw the plugin stays the interface. It serves the 2026-07-28 revision and, for 2025-era clients, the stateless fallback; `GET` and `DELETE` answer `405`.
- **Who does what.** jeeves supplies the mechanics: tool definitions, dispatch, the origin check, the call to your `authenticate`, credential forwarding and result mapping. Your component makes every security decision: who the caller is, what they may do where, which entries become tools, where `/mcp` is registered and which address the app listens on.
- **Tools** come from the same shared tool definition as plugin tools, in catalog order: the entry's `description` (no override), the merged input schema and hints from `kind`. Per entry you can rename fields with `inputAliases`, fill omitted parameters with `defaults` (still in the schema, no longer required, overridable), pin parameters with `fixed` (removed from the schema and always sent, so a client can't see or override them) and set a `timeoutMs`: the shared [tool settings](#tool-settings). The content-level `timeoutMs` is the default (120 s). The definitions are built once, at registration: an unknown entry, settings the shared schema refuses (a `timeoutMs` that isn't a positive integer, say), an entry with a `*` path parameter and no alias for it (`inputAliases: { '*': 'path' }`, as for plugin tools), a bad alias, a `defaults` or `fixed` key that names no parameter (from 0.15.0 for `defaults`), a parameter in both `defaults` and `fixed`, or an entry with a binary request body throws from `registerMcpEndpoint`. `prepareCatalogMcpServer` does the same for a host that serves MCP another way.
- **`authenticate` is required.** It runs on every `/mcp` request after the origin check; throw to refuse. The error goes to your app's error handler, so with `registerErrorHandlers` a `defineError` error keeps its status, code and message. If your access hook covers only the catalog scope and refuses routes without a catalog entry, register `/mcp` outside that scope.
- **Each tool call** goes to the app's own route through `app.inject`, so auth, validation and error mapping are the HTTP API's, and the route checks the caller again. The call carries only the caller's credential headers that the **selected tools'** entries declare: `authorization` for a `bearer` scheme and the lower-cased name of a `header` scheme. A header declared only by entries that aren't tools (a key-exchange route's `X-API-Key`, say) is not forwarded. Never a cookie (even if the catalog declares one) and never a query key.
- **`credentialHeaders`** (from 0.13.0) narrows that set: lower-case names, each one a selected tool declares, for example `credentialHeaders: ['authorization']`. `[]` forwards nothing. A name the selected tools don't declare, or `cookie`, throws at registration. `credentialHeaderNames(catalog)` lists a catalog's credential headers, as before; the endpoint applies it to the selected entries.
- **Results.** JSON and every non-2xx response map as plugin tools map them. A 2xx response whose entry declares a `text/*` type (`text/markdown`, `text/plain`) is one `text` block holding the body unchanged: no JSON quoting, real newlines (0.13.0; plugin tools still return text JSON-quoted). A 2xx PNG, JPEG, GIF or WebP becomes an MCP `image` result, up to `maxImageBytes` (default 5 MiB; larger is an error result, never truncated). SVG is returned as text. Declare `contentType: 'image/*'` for a route that picks the image type per response, and set the concrete type in the result's `headers['content-type']`: a 2xx reply without a concrete, matching one (a 204 included) is a logged 500. Plugin tools keep treating binary as an error.
- **Body limit.** Tool arguments travel in the `/mcp` request body, limited by the endpoint's `bodyLimit` (default the app's). For tools with large inputs (base64 content), raise it and the target entry's own `bodyLimit`.
- A request with a browser `Origin` that isn't allowed gets `403` (DNS rebinding); requests without `Origin` (CLI clients) pass. `allowedOrigins` takes hostnames and defaults to the localhost ones.
- **`allowedOrigins: '*'`** (from 0.14.0) turns the `Origin` check off, so browser-hosted clients whose origins you can't list in advance can reach `/mcp`. The check guards an endpoint trusted for where it listens; it protects nothing on an endpoint that needs a credential the browser doesn't attach by itself. Use `'*'` only when both hold: your `authenticate` requires a bearer token (or another header credential), never a cookie; and any CORS your app sends on `/mcp` doesn't allow credentials (no `Access-Control-Allow-Credentials`). CORS is your app's plugin, including the `OPTIONS` preflight: headers it sets on the reply reach the client. So does what your error handler adds to a refusal from `authenticate`, such as an OAuth `WWW-Authenticate` challenge (expose it through your CORS).
- `/mcp` is as reachable as your other routes: it listens wherever the app listens.
- `instructions` are sent with the response that carries them (`initialize`, and `server/discover` in the 2026-07-28 revision); `skill` is served as a `text/markdown` resource. From 0.13.0 either text can be a function, `() => string | Promise<string>`, typically `composeContent` of a recipe in the `runtime` context (see [the content guide](./content.md)). Instructions are resolved only for a request whose response carries them, so a tool call costs no package read; the skill text is resolved on each read of the resource. An updated part reaches the next session's instructions and the next read with no restart. A function that throws is logged at `error` and the request is served without it: no instructions, or a skill read answered "resource not found".

Install `@modelcontextprotocol/server` in `service`. Importing `/mcp` with `await import()` keeps it out of the startup path of a service that leaves it optional.

**Testing `/mcp`** (from 0.13.0). `@karmaniverous/jeeves/mcp/testing` drives the endpoint on your app through `app.inject`, no socket: raw 2025-era JSON-RPC (`rpcTo`, `resultOf`, `messageOf`, `INITIALIZE`) and a real MCP client (`mcpClient`, `textOf`, `injectFetchFor`). `rpcTo` and `mcpClient` take `{ headers, path }` (`mcpClient` also `modern`, to pin the 2026-07-28 revision); `path` defaults to `/mcp`. It needs `@modelcontextprotocol/client` (an optional peer, the same major as the server; a dev dependency of `service`) and is not browser-safe.

```ts
import {
  INITIALIZE,
  mcpClient,
  resultOf,
  rpcTo,
  textOf,
} from '@karmaniverous/jeeves/mcp/testing';

it('serves the guide raw, as the route does', async () => {
  const app = await buildApp(); // registers the routes and /mcp
  const init = resultOf(await rpcTo(app, 'initialize', INITIALIZE));
  expect(init.instructions).toContain('# Acme');

  const { mcp } = await mcpClient(app, {
    headers: { authorization: `Bearer ${KEY}` },
  });
  const text = textOf(
    await mcp.callTool({ name: 'acme_guide', arguments: {} }),
  );
  expect(text).toBe((await app.inject('/guide')).body); // text/markdown: no decoding
  await mcp.close();
});
```

## 9. Binary request bodies

```ts
{
  name: 'upload',
  method: 'PUT',
  path: '/upload/*',
  description: 'Upload a file.',
  params: z.object({ '*': z.string() }),
  requestContentType: 'application/octet-stream',
  bodyLimit: 50 * 1024 * 1024,
  response: z.object({ path: z.string(), size: z.number() }),
  auth: bearer,
  kind: 'write',
}
```

- An entry with `requestContentType` takes raw bytes instead of a JSON `body`; its method is `POST`, `PUT` or `PATCH`, and `bodyLimit` is required. The handler's `body` is a `Buffer`. Another content type, JSON included, answers 415; a body over `bodyLimit` answers 413. The parser applies to that route only.
- `bodyLimit` also works on JSON entries, to raise one route's limit above the app's.
- The body is read after `onRequest` hooks: authenticate there and an unauthenticated upload is refused before a byte is read. A hook that runs later reads up to `bodyLimit` first.
- OpenAPI documents the body as `format: binary`. The client method takes the body as `Uint8Array | Blob`.
- Such an entry is never a tool (tool input is JSON): selecting it as a plugin or MCP tool throws. MCP clients upload large files with the route directly (`curl --data-binary`).

## 10. Confirmation for destructive entries

This section is for the component author implementing the refusal. What the assistant should do when it meets one is the platform content part `platformContent.destructiveConfirmation` (see [Platform content parts](./content.md)): put that part in your MCP instructions and skill rather than restating it.

A tool result is read as success whenever the status is 2xx, so a model can report "done" for a call that did nothing. A route that refuses until the user confirms must refuse with an **error**: for example `428` with a code like `ACME_CONFIRMATION_REQUIRED`, whose message says nothing was done, what would happen and the next step (ask the user, then call again with a confirmation flag such as `userConfirmed: true`). Offer a preview only when asked for (`dryRun: true`), as a 2xx clearly labelled as a preview. Never answer a refused call with a 2xx.

## Checklist

- [ ] One `zod` in `npm ls zod`.
- [ ] Catalog in `core` with `standardEntries`; your own `status`/`config`/`configApply` entries removed.
- [ ] `promptRules` and `skill` exported from `core` and on the descriptor; the plugin build writes `SKILL.md`.
- [ ] `openapi.json` committed; build script writes it; drift test passes.
- [ ] Auth hook before `registerCatalogRoutes`, exempting `/openapi.json`; 401 tests per protected entry.
- [ ] Every response schema names every field or is loose; responses tested; `responseValidation: 'strict'`.
- [ ] Plugin tools from the catalog; tool names and results checked against the previous release.
- [ ] `/mcp` registered with an `authenticate` that admits only your callers; a tool call to a protected entry tested with and without the key; no cookie reaches a route.
- [ ] Image routes declare their type (or `image/*` with a concrete reply type); large-input tools have `bodyLimit` raised on `/mcp` and the entry.
- [ ] Destructive entries refuse unconfirmed calls with an error, never a 2xx; the instructions include `platformContent.destructiveConfirmation`.
- [ ] Config handlers get `redact` for every secret path; a test shows `?path=` can't reach one and a round trip of the marker is refused.
- [ ] `/mcp` forwards only the headers your tools need (the derived default, or `credentialHeaders`).
- [ ] The service CLI gets `createServiceCli(descriptor, { catalog })`; replacement `config` commands are dropped, or kept on purpose where their CLI is part of your contract.
