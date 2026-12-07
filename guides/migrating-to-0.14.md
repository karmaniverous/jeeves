---
title: Migrating to 0.14.0
---

# Migrating to 0.14.0

0.14.0 adds two options so a component can serve MCP and HTTP clients that authenticate with OAuth. Both are additive: there is nothing to migrate, and every released component installs 0.14.0 as it is (before release it is proven to pass their gates on its packed tarball, Decision 73). Core still issues, checks and stores no tokens: an authorization server is the component's own (jeeves-server's, from 3.19).

## Depend on `^0.14.0`

Move every package to the same caret range when you want either option. `^0.14.0` admits 0.14 patches and nothing else while core is 0.x.

## What you can adopt

| What | Where | Guide |
| --- | --- | --- |
| `allowedOrigins: '*'`: no `Origin` check on `/mcp` | `registerMcpEndpoint` (`@karmaniverous/jeeves/mcp`) | [Adopting the Endpoint Catalog: MCP endpoint](endpoint-catalog.md) |
| `options.oauth2`: an OAuth 2.0 authorization-code scheme in the OpenAPI document | `buildOpenApiDocument`, `writeOpenApiDocument`, `checkOpenApiDrift` (`@karmaniverous/jeeves/openapi`) | [Adopting the Endpoint Catalog: OpenAPI](endpoint-catalog.md) |

**`'*'` is for bearer-only endpoints.** Use it only when your `authenticate` requires a credential the browser doesn't attach by itself (a bearer token, never a cookie) and any CORS you send on `/mcp` doesn't allow credentials. Then a hostile page has nothing to borrow, and the check would only block browser-hosted clients. The default stays the localhost names.

**Pass the same OpenAPI options to the writer and the drift check.** `writeOpenApiDocument` and `checkOpenApiDrift` take the options as a new last parameter. A check without the options the writer had reports the `oauth2` scheme as drift. A `name` that collides with one of your catalog's scheme keys, or a scope from `scopesOf` missing from `scopes`, throws from all three functions, so a mistake fails your build or your drift test rather than reaching clients. Without the option your document is unchanged, byte for byte.
