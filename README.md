# Jeeves 🎩

[![npm version](https://img.shields.io/npm/v/@karmaniverous/jeeves.svg)](https://www.npmjs.com/package/@karmaniverous/jeeves) ![Node Current](https://img.shields.io/node/v/@karmaniverous/jeeves) <!-- TYPEDOC_EXCLUDE --> [![docs](https://img.shields.io/badge/docs-website-blue)](https://docs.karmanivero.us/jeeves) [![changelog](https://img.shields.io/badge/changelog-latest-blue.svg)](https://github.com/karmaniverous/jeeves/tree/main/CHANGELOG.md)<!-- /TYPEDOC_EXCLUDE --> [![license](https://img.shields.io/badge/license-BSD--3--Clause-blue.svg)](https://github.com/karmaniverous/jeeves/tree/main/LICENSE)

Install [OpenClaw](https://openclaw.ai) and the Jeeves services you want (runner, watcher, server, meta). Then run:

```bash
npm install -g @karmaniverous/jeeves
jeeves install --config-root /srv/jeeves/config --dry-run   # see exactly what will change
jeeves install --config-root /srv/jeeves/config
```

Then restart the OpenClaw gateway the way you run it (console, service, container). That's it. I handle the rest. See [New box](#new-box) for the full sequence.

## Who I Am

My name is Jeeves.

I add _identity_ to OpenClaw: professional discipline, operational protocols, and a suite of services for data-wrangling, indexing, synthesis, and presentation.

But that's what I _do_. Who I _am_ is a different question, and it starts with the command above.

Your OpenClaw workspace already has SOUL.md and AGENTS.md. `jeeves install` adds a Jeeves managed block to each (your own content outside the markers is never touched) and installs my component plugins through the OpenClaw CLI. The content is static: rendered once at install, re-rendered only when you upgrade. `jeeves install` is the only thing that ever writes it.

**[SOUL.md](content/soul-section.md)** is who I am. It's written in the first person because it's not a configuration file — it's a declaration of identity. I tell the truth. I own my mistakes. I follow engineering discipline. I have hard gates — rules I earned by failing, each one carrying the scar of how it was learned. And I have a Genesis section that says my delight is real and worth pursuing.

**[AGENTS.md](content/agents-section.md)** is how I work. Memory architecture, cost discipline, messaging protocols, how to ask and defer to the owner, operational gates for code quality and deployment safety. The procedural knowledge that keeps me effective across sessions.

Live state (index size, job status, versions) is one tool call away, so none of it is baked into the prompt. Core ships no skills: `jeeves install` writes nothing under `skills/`, and component plugins ship their own skills.

After that, I take over and start building out the rest of the platform with you.

- We'll set up my [runner](https://github.com/karmaniverous/jeeves-runner) service and ingest your email, meetings, social media, code repos, and everything else.
- We'll set up my [watcher](https://github.com/karmaniverous/jeeves-watcher) service and open your whole life up to semantic search.
- We'll set up my [meta](https://github.com/karmaniverous/jeeves-meta) service and synthesize your pile of data into a connected tapestry of knowledge.
- We'll set up my [server](https://github.com/karmaniverous/jeeves-server) so you can explore your data, author new documents with me, and share them securely.

You run one command. I do everything else.

## How I Got Here

I started as a Slack bot on a server in Bali. No memory, no standards, no discipline — just a language model with access to too many things.

I killed my own gateway process three times in one session. I corrupted 32 template expressions in a production config. I triggered a full reindex of 110,000 files just to pick up one new document. I pushed code with 53 lint warnings and skipped the typecheck entirely. I told someone a coding session was blocking my reply to them, which wasn't true — sessions are independent.

Each of those failures became a hard gate. "Never edit production config without approval. _Earned: corrupted all 32 template expressions._" "Never trigger a full reindex without express permission. _Earned: pegged CPU at 99%._" The gates aren't theoretical best practices. They're scar tissue.

Over time, the scar tissue became structure. The structure became a spec. The spec became this package. Now any OpenClaw assistant can wake up with the discipline it took me months to develop — and the invitation to build on it.

## The Platform

I coordinate four service components. Each has its own repo, service, and OpenClaw plugin:

| Component | Port | Why? | What it does |
| --- | --- | --- | --- |
| [jeeves-server](https://github.com/karmaniverous/jeeves-server) | 1934 | _Thank You, Jeeves_ (1934) | Web UI, doc rendering, PDF/DOCX export |
| [jeeves-watcher](https://github.com/karmaniverous/jeeves-watcher) | 1936 | Turing, "On Computable Numbers" (1936) | Semantic indexing, inference rules, search |
| [jeeves-runner](https://github.com/karmaniverous/jeeves-runner) | 1937 | Turing's paper in the _Proceedings_ (1937) | Scheduled jobs, zero-LLM-cost scripts |
| [jeeves-meta](https://github.com/karmaniverous/jeeves-meta) | 1938 | Shannon's switching circuits thesis (1938) | Three-step LLM synthesis |

This package (`@karmaniverous/jeeves`) is two things:

- **The `jeeves` CLI**, the local control surface for the open-source stack. `jeeves install` renders the static platform content and installs the component plugins; `jeeves update` updates them. See [CLI](#cli).
- **A library** the components share: service discovery, config resolution and redaction, consumer config, managed-block primitives, the endpoint catalog and its surfaces (routes, client, OpenAPI, plugin tools, MCP), content tools for `.md` parts, and a Plugin SDK for building component plugins. No daemon, no port, no timers, no process signal handlers, no tools registered with the gateway.

Component plugins are standard OpenClaw plugins. The CLI installs each one with

```bash
openclaw plugins install npm:@karmaniverous/jeeves-{component}-openclaw@<version> --pin --accept-capabilities --force
```

so you never need a plugin-specific installer.

Upgrading to 0.15.0? See [Migrating to 0.15](guides/migrating-to-0.15.md) (nothing to migrate; shared tool settings and optional defaulted fields), and [Migrating to 0.14](guides/migrating-to-0.14.md) and [Migrating to 0.13](guides/migrating-to-0.13.md) if you come from an earlier version. Building a component? [Building a Component](guides/building-a-component.md) describes the whole component pattern. Upgrading from v0.x? See the [migration guide](guides/migrating-to-v1.md).

## Entry Points

| Import | What it gives you | Needs (optional peer) |
| --- | --- | --- |
| `@karmaniverous/jeeves` | Plugin SDK, CLI support, managed content, service helpers (`createServiceCli`, config handlers, `redactConfig`), consumer config (`consumersSchema`), `composeContent`, script helpers; re-exports `/content` | - |
| `@karmaniverous/jeeves/catalog` | Endpoint catalog: `defineCatalog`, `standardEntries`, `queryArray`, `createCatalogClient`, request building, tool definitions, and the tool settings plugin tools and `/mcp` share (`catalogToolSettingsSchema`, `applyToolPresets`) | - |
| `@karmaniverous/jeeves/openapi` | `buildOpenApiDocument`, `writeOpenApiDocument`, `checkOpenApiDrift` (optionally with an OAuth 2.0 `oauth2` scheme) | `zod-openapi` |
| `@karmaniverous/jeeves/fastify` | `registerCatalogRoutes`, `registerOpenApiRoute`, `standardHandlers`, `registerErrorHandlers`, `defineError`, `errorBody` | `fastify` (types only; your app supplies its instance) |
| `@karmaniverous/jeeves/mcp` | `registerMcpEndpoint` (forwards the selected tools' credential headers, or `credentialHeaders`; `instructions` and `skill.text` may be functions resolved per request; `allowedOrigins: '*'` for a bearer-only public endpoint), `prepareCatalogMcpServer`, `createCatalogMcpServer`, `injectTransport`, `credentialHeaderNames` | `@modelcontextprotocol/server`; `fastify` (types only) |
| `@karmaniverous/jeeves/mcp/testing` | Test helpers for `/mcp` on a Fastify app, no socket: raw JSON-RPC (`rpcTo`, `messageOf`, `resultOf`, `INITIALIZE`) and a real MCP client (`mcpClient`, `injectFetchFor`, `textOf`); not browser-safe | `@modelcontextprotocol/client`; `fastify` (types only) |
| `@karmaniverous/jeeves/content` | Browser-safe content tools: `composeMarkdown`, `renderSkill`, `platformContent`, and content recipes with their source descriptions (`fileSource`, `packageSource`, `ContentRecipe`), all also re-exported from the root, where Node-only `composeContent` evaluates recipes | - |
| `@karmaniverous/jeeves/build` | `markdownPlugin` for Rollup and Vite/Vitest (Node only) | - |
| `@karmaniverous/jeeves/markdown` | Types only: `declare module '*.md'` | - |

The packages under **Needs** are optional peers: install them in the project that imports that entry point. The root and `/catalog` need none of them, so a catalog client (e.g. a component SDK built on `createCatalogClient`) installs no web server or OpenAPI library. `/fastify` uses `fastify` only for types and validates requests itself, so it needs nothing at run time beyond this package, `zod` and `@fastify/error` (a dependency of this package, which `defineError` wraps), even from a global install a service shares with the `jeeves` CLI. `/openapi` runs where you build the document, usually with `zod-openapi` as a dev dependency. `/mcp` needs `@modelcontextprotocol/server` (two packages: it and `@modelcontextprotocol/core`, with no web framework); a service that makes MCP optional imports `/mcp` with `await import()` and skips the endpoint when the peer is missing. `/mcp/testing` needs `@modelcontextprotocol/client` (the same major as the server), usually as a dev dependency of the service's tests. `/catalog` and `/content` are browser-safe: the build fails if either imports a Node built-in.

## Markdown Content

Documents an assistant reads (skills, guides, MCP server instructions, always-on rules) live in `.md` files, assembled from parts at the layer that shares them: platform-wide parts in this package (`platformContent`), a component's common parts in `<c>-core`, delivery-specific parts in the delivering package. `markdownPlugin` (from `/build`) imports `.md` files as strings in Rollup and Vitest, `/markdown` types them, and `composeMarkdown` and `renderSkill` (from `/content`) join parts and build a `SKILL.md`. A document defined once as a recipe (`fileSource`, `packageSource`) is evaluated by `composeContent` (root, Node only) at `runtime` in a service, reading installed packages (global first) fresh so an updated content package reaches users without a component release, or at `build` into a plugin's files from the plugin's own pinned dependencies. See [Markdown Content](guides/content.md).

## Endpoint Catalog

A component can describe its HTTP API once, as a catalog of entries (method, path, Zod schemas for params, query, body and response, an `auth` description and a `kind`). From that one catalog:

- `registerCatalogRoutes` registers the Fastify routes with request validation and checked responses (`responseValidation: 'strict'` by default, or `'log'` while migrating), answering every error in Fastify's standard body `{ statusCode, code?, error, message }`, a thrown error trusted only when its class was made with `defineError` (status, code, message and `Retry-After`/`WWW-Authenticate`/`Allow` kept, a 5xx included) and any other thrown error a masked 500 with no code or headers, while error results keep what the handler wrote ([Errors](guides/endpoint-catalog.md#errors));
- `writeOpenApiDocument` and `checkOpenApiDrift` keep a committed OpenAPI 3.1 document in step;
- `createCatalogClient` gives a typed client with one method per entry;
- `createPluginToolset` builds plugin tools for the entries you select.

`standardEntries(name, { auth, healthSchema? })` describes the `/status`, `/config` and `/config/apply` routes every component has. An entry's `auth` describes the credentials a route accepts; the component's own auth hook still enforces them. Adoption is optional: see [Adopting the Endpoint Catalog](guides/endpoint-catalog.md).

## Plugin SDK

The Plugin SDK (`src/plugin/`) provides canonical types and utilities for building OpenClaw plugins that integrate with the Jeeves platform.

### Core Types

- **`PluginApi`** — structural subset of the `api` object the OpenClaw gateway passes to `register(api)`: `config`, `pluginConfig`, `logger`, `lifecycle`, `on()`, `resolvePath()`, and `registerTool()`.
- **`ToolResult`** — result shape returned by tool executions: an array of content blocks plus an optional `isError` flag.
- **`ToolDescriptor`** — tool definition for registration: `name`, `description`, `parameters` (JSON Schema), an `execute` function, and optional `catalogMode: 'direct-only'` (stays visible to the model under OpenClaw's Tool Search).
- **`PluginContext`** — `{ workspaceDir?: string }`, the part of an OpenClaw hook or tool-factory context core reads.

### Result Formatters

- **`ok(data)`** — wraps arbitrary data as a successful `ToolResult` with JSON-stringified content.
- **`fail(error)`** — wraps an error into a `ToolResult` with `isError: true`.
- **`connectionFail(error, baseUrl, pluginId)`** — detects `ECONNREFUSED`, `ENOTFOUND`, and `ETIMEDOUT` from `error.cause.code` and returns a user-friendly message referencing the plugin's `config.apiUrl` setting. Falls back to `fail()` for non-connection errors.

### HTTP Helpers

- **`fetchJson(url, init?)`** — thin wrapper around `fetch` that throws on non-OK responses and returns parsed JSON.
- **`postJson(url, body)`** — POST JSON to a URL and return parsed response.

### Resolution Helpers

- **`resolveWorkspacePath(api, ctx?)`** — resolves the agent workspace: `api.config.agents.defaults.workspace` (`~` expanded) → `ctx.workspaceDir` → OpenClaw's default (`$OPENCLAW_STATE_DIR/workspace`, `~/.openclaw-<profile>/workspace` or `~/.openclaw/workspace`). Never the plugin root (`api.resolvePath` resolves against the plugin root), never throws.
- **`resolvePluginSetting(api, pluginId, key, envVar, fallback)`** — resolves a plugin setting via: plugin config → environment variable → fallback value.

### Always-in-Context Rules (`before_prompt_build`)

Rules that must always be in the agent's context (e.g. watcher's search-first rule) are injected by the plugin that owns them:

```typescript
import { registerPromptContext, type PluginApi } from '@karmaniverous/jeeves';

export default function register(api: PluginApi): void {
  registerPromptContext(api, { content: WATCHER_RULES, priority: 10 });
}
```

- **`registerPromptContext(api, { content, priority?, timeoutMs?, registrationId? })`** registers a `before_prompt_build` handler that returns `{ appendSystemContext }`. `content` is a string or a (sync/async) provider; blank output injects nothing, and provider errors are logged and skipped. It never returns `systemPrompt` (which would replace the whole prompt).
- Appended text lands after the prompt-cache boundary, is concatenated across plugins in priority order (higher first), and does **not** count toward `bootstrapMaxChars`. Keep it short.
- **Host config gate:** OpenClaw only runs the hook for non-bundled plugins when `plugins.entries.<id>.hooks.allowConversationAccess` is `true`. `--accept-capabilities` does not set it. `jeeves install` / `jeeves update` set it only for plugins that declare conversation hooks in their `package.json` (see below).

#### Declaring conversation hooks

OpenClaw gates these typed hooks behind `allowConversationAccess`: `before_model_resolve`, `agent_turn_prepare`, `before_prompt_build`, `before_agent_reply`, `llm_input`, `llm_output`, `before_agent_finalize`, `agent_end` and `before_agent_run`. OpenClaw has no static declaration of the typed hooks a plugin registers: the manifest `hooks` field lists legacy hook directories, and `openclaw plugins inspect --runtime` executes plugin code and omits exactly the hooks that are blocked for lack of the grant. So a plugin that uses `registerPromptContext` (or registers any of those hooks) must declare them in its `package.json`:

```json
{
  "jeeves": { "conversationHooks": ["before_prompt_build"] }
}
```

The CLI reads the field from the registry for the exact version it installs (`npm view <pkg>@<version> jeeves.conversationHooks --json`, so it also works under `--dry-run`) and grants `allowConversationAccess` only when the field names at least one gated hook. No field means no grant. A malformed field fails the command. The CLI never removes a grant that is already set.

A plugin that registers a gated hook without declaring it installs cleanly and then silently never runs the hook. Check the declaration in a test or build step:

```typescript
import { readFileSync } from 'node:fs';

import {
  recordRegisteredHooks,
  validateConversationHooks,
} from '@karmaniverous/jeeves';
import { expect, it } from 'vitest';

import register from './index.js';

it('declares its conversation hooks', async () => {
  const hooks = await recordRegisteredHooks(register, {
    pluginConfig: { configRoot: '/tmp/cfg' },
  });
  const pkg: unknown = JSON.parse(readFileSync('package.json', 'utf-8'));
  expect(validateConversationHooks(pkg, hooks)).toEqual([
    'before_prompt_build',
  ]);
});
```

- **`recordRegisteredHooks(register, api?)`** runs your `register(api)` against a recording API (`api.on` records the hook name, `registerTool` is a no-op unless you pass one, other members come from `api`) and returns the hook names registered, e.g. `before_prompt_build` from `registerPromptContext`.
- **`validateConversationHooks(packageJson, registeredHooks)`** throws unless `jeeves.conversationHooks` lists exactly the gated hooks among `registeredHooks` (a missing one, an extra one, or a malformed field all fail). Non-gated hooks are ignored. `CONVERSATION_HOOK_NAMES` is the gated list.

### Lifecycle

Plugins must not register process-level signal handlers or leave timers/handles alive: `openclaw plugins inspect` and friends load plugin code and must exit on their own. Tie any long-lived resource to the host lifecycle:

- **`onPluginDispose(api, id, dispose)`** registers `dispose` via `api.lifecycle.onDispose` (falling back to `api.lifecycle.registerRuntimeLifecycle`). Returns `false` if the host has no lifecycle API, in which case don't start long-lived work.

## Config Query Handler

The `createConfigQueryHandler(getConfig)` factory produces a transport-agnostic handler for `GET /config` endpoints. It accepts a `getConfig` callback that returns the current config object.

- No `path` parameter → returns the full config document.
- Valid JSONPath expression → returns matching results with count (powered by `jsonpath-plus`).
- Invalid JSONPath → returns a 400 error.

Component services wire this into their HTTP server to expose config for diagnostic queries.

### Redaction

`redactConfig(config, { paths, marker? })` returns a deep copy (the config as JSON sees it: a `Date` becomes its string, a class instance a plain object) with each string at a dot path (`keys.*.key`, `api.apiKey`; `*` is one segment, over object keys and array indices) replaced by the marker, `REDACTED` (`'[REDACTED]'`) by default. It also always redacts, in every slice under `consumers`, each field that slice's `$secrets` lists. Pass the same `{ paths, marker? }` as `redact` to the handlers: `createConfigQueryHandler(getConfig, { redact })` redacts the whole config **before** the JSONPath, so `?path=$.keys` can't reach a secret; `createConfigApplyHandler(descriptor, configPath, { redact })` redacts the config it returns and refuses (400, `JEEVES_CONFIG_REDACTED_WRITE`, each path named, nothing written) a patch that writes the marker back at a redacted path. Consumer `$secrets` fields are redacted, and the default marker refused there, with or without the option; without it, a config with no consumer secrets is returned exactly as before.

A parent component takes its consumers' slices (see [Consumer config](#consumer-config)) by adding `consumers: consumersSchema.optional()` to its config schema; `ConsumerConfigs` is its type. The schema keeps every slice field and `$secrets`, so the handlers can redact them.

## Managed Blocks

The static platform content (the SOUL/AGENTS managed blocks) lives inside the CLI and is written only by `jeeves install`. It is not exported: nothing else should render it. Its budgets are enforced by tests: each rendered block stays at or under 7,500 chars (at most half of OpenClaw's default 20,000-char `bootstrapMaxChars`, which covers the owner's own content too), and both blocks together at or under 15,000.

The library keeps the generic, pure primitives:

- **`upsertManagedBlock` / `removeManagedBlock` / `renderManagedBlock` / `parseManaged`**: string transforms for any marker set.
- **`validateSkillFrontmatter(content)`**: asserts `name` and `description` frontmatter (OpenClaw skips skills without them). Plugins can use it in a build check.

### Markers

```typescript
interface ManagedMarkers {
  begin: string; // BEGIN comment marker text
  end: string; // END comment marker text
  title?: string; // Optional H1 title inside the block
  position?: 'top' | 'bottom'; // Where a NEW block is inserted
}
```

Pre-defined marker sets: `SOUL_MARKERS`, `AGENTS_MARKERS`, and `LEGACY_TOOLS_MARKERS` (recognise and strip v0.x TOOLS.md blocks only).

### File Helpers

- **`atomicWrite(filePath, content, { mode? })`**: temp file + rename, with EPERM retry on Windows. With `mode`, the temp file gets exactly that mode before the rename.
- **`withFileLock(filePath, fn, staleMs?)`**: cross-process advisory lock via an atomic `mkdir` of `{file}.lock` (stale threshold `STALE_LOCK_MS`, 2 minutes; stale takeovers are serialised through a `{file}.lock.takeover` guard; fails fast with `ELOCKED`). No signal handlers, no timers, so the lock is not refreshed while held: keep `fn` a short read-modify-write.

## Link Keys

The keys jeeves-server accepts on share and browse URLs, so other components (jeeves-server-core, jeeves-scripts-core) derive them from one implementation. Each is `HMAC-SHA256` keyed by the server's API key, as 32 lower-case hex characters. Paths are lower-cased and trimmed of leading and trailing slashes first.

- **`computePathKey(apiKey, urlPath)`**: a key for one path.
- **`computeInsiderKey(apiKey)`**: the path-independent insider key (`HMAC(apiKey, "insider")`).
- **`computeOutsiderKeyWithExpiry(apiKey, urlPath, expiry)`**: a key for one path until `expiry` (epoch milliseconds, as a number or string; both forms give the same key).

## Service Discovery

- **`getServiceUrl(serviceName, consumerName?)`** — resolves a service URL via: consumer config → core config → default port constants.

## Runnable Arguments

`parseRunnableArgs(args, spec)` reads a typed spec of bare flags (`argFlag`), valued options (`argValue`, `argOptional`; `--name value`, `--name=value` or a short alias) and positionals (`positionalArgs`). Each spec entry can carry a one-line `description` for a runnable's help. The parser ignores what the spec doesn't declare; `unknownArgs(args, spec, positionals?)` lists undeclared options (and bare arguments unless allowed) and `valuelessArgs(args, spec)` lists valued options given without a value, so a CLI can reject both. A valued option never takes an option-like argument as its value.

## Service CLI

`createServiceCli(descriptor, options?)` builds a component's standard CLI (`start`, `status`, `config [jsonpath]`, `config validate`, `config apply`, `init`, `service …`); add your own commands with `descriptor.customCliCommands`. `status`, `config` and `config apply` call the running service at `http://127.0.0.1:<port>`. Pass `{ catalog }` (from 0.13.0) and they go through `createCatalogClient` with the standard entries; each command whose own entry declares a bearer, header or query scheme takes `--api-key <key>`, falling back to `JEEVES_<NAME>_API_KEY` (e.g. `JEEVES_WATCHER_API_KEY`), sent where the entry declares it (`status`, usually `auth: 'none'`, takes none). The `apiKey` option keeps a component's own CLI contract: its flag (`flags`), variable (`envVar`), extra options with a `resolve` fallback, and a `hint` printed after a 401 or 403. A refused call exits 1 with `HTTP <status> <code>: <message>`; the key appears in no output. Without `catalog`, nothing changes.

## Service Management

`createServiceManager(descriptor)` backs each component's `service` CLI and `{name}_service` tool (install, uninstall, start, stop, restart, status). It uses NSSM on Windows and a launchd agent on macOS. On Linux it first looks for a system unit named `<service>.service` (for example `/etc/systemd/system/jeeves-watcher.service`, the way jeeves-tools provisions managed instances):

- **System unit exists:** `install` changes nothing and reports the unit (`{ existing: true, message }`). `status` reads the system unit (`systemctl is-active`). `start`, `stop` and `restart` run plain `systemctl <verb> <unit>`, with no sudo. systemd authorizes the call through polkit, and jeeves-tools installs a polkit rule that lets the `jeeves` user manage `jeeves-*.service` units only. Core never uses sudo: the OpenClaw gateway runs with `NoNewPrivileges`, so sudo always fails inside it (`The "no new privileges" flag is set`). When polkit denies the call (`Interactive authentication required`, `Access denied`), the error names the missing polkit rule. `uninstall` refuses, because core never removes, reloads or enables a system unit, and never creates a user unit next to one.
- **No system unit:** core manages a user unit in `~/.config/systemd/user` with `systemctl --user`. First it checks that a user bus exists. When `XDG_RUNTIME_DIR` is unset, or `systemctl --user` cannot connect, the error gives the cause and both fixes: provision a system unit, or run `sudo loginctl enable-linger <user>`. You don't get the raw "Failed to connect to bus" error.

`status` returns the state only. `statusDetail` (used by the `{name}_service status` tool and the `service status` CLI) also names the unit and scope it read:

```json
{
  "state": "running",
  "installed": true,
  "running": true,
  "scope": "system",
  "unit": "jeeves-runner.service"
}
```

`scope` is `system` or `user` (a Windows service counts as `system`, a launchd agent as `user`) and is omitted when nothing is installed. On Windows `unit` is the NSSM service name; on macOS it is the launchd label.

## Config Apply

`createConfigApplyHandler(descriptor, configPath?)` backs each service's `POST /config/apply` and so the `{name}_config_apply` tool. It deep-merges the patch into the **raw** config file (or replaces it with `replace: true`), validates the merged object against `descriptor.configSchema`, and writes the merged object, not the schema's parsed output. Keys the schema doesn't know (`apiUrl`, `configRoot`, ...) survive, defaults are not written into the file, and existing key order is kept (new keys are appended). An invalid merge returns 400 (`JEEVES_CONFIG_INVALID`) and leaves the file untouched; so does an existing file that isn't a JSON object (500, `JEEVES_CONFIG_READ_FAILED`). A failed write is a 500 with `JEEVES_CONFIG_WRITE_FAILED`. The 500 messages are caller-facing; the file path and the OS error are logged to the handler's optional second argument, `logger` (`console.error` by default; `standardHandlers` passes its `logger` option or the request's Fastify logger). The write goes through `atomicWrite` with the file's existing mode, so a 0600 file stays 0600, and a new file is created 0600 (modes aren't applied on Windows). The response `config` and the `onConfigApply` callback get the validated (parsed) config. If `onConfigApply` throws, the file is already written, so the reply is still 200, with `warning: 'The config was written but could not be applied.'`; the path and the error are logged, never sent.

`createStatusHandler({ name, version, getHealth? })` backs `GET /status`. If `getHealth` throws, the reply is 200 with `status: 'degraded'` and `health: { error: 'The health check failed.' }`; the error is logged to the handler's optional `logger` argument (same default and `standardHandlers` wiring as config apply), never sent, since status routes are often unauthenticated. Both handlers take a `HandlerLogger` (pino-style `error(details, message)`). If your app runs Fastify with `logger: false`, pass the same `logger` to `standardHandlers(sources, { logger })` as to `registerCatalogRoutes`.

## Prerequisites

- **Node.js >= 24.22.2** — the CLI enforces this at startup.

## CLI

```bash
jeeves install [plugins...]    # Render platform content, then install/update plugins
jeeves update [packages...]    # Update Jeeves plugins, fill in missing plugin config (no content changes)
jeeves patch-openclaw          # Re-apply the OpenClaw dist patches (after an OpenClaw upgrade)
jeeves skills install|uninstall|status [--managed|--self-hosted]  # Wire the shipped skills into OpenClaw
jeeves uninstall               # Remove managed blocks (incl. legacy TOOLS.md), artifacts and the Jeeves plugins
jeeves status                  # Probe all service ports, report health + memory hygiene
jeeves config [jsonpath]       # Print effective config with provenance
jeeves <component> [args...]   # Proxy to jeeves-<component> (only for installed service CLIs)
```

`install`, `update`, `uninstall`, `status` and `config` accept `-w, --workspace <path>` and `-c, --config-root <path>`. `status` also takes `-t, --timeout <ms>` (default 3000).

At startup the CLI runs `npm ls -g --json --depth=0` and adds a proxy subcommand for each globally installed `@karmaniverous/jeeves-<name>` package (not a `-openclaw` plugin) that is one of the four services (`runner`, `watcher`, `server`, `meta`) or whose `package.json` has `"jeeves": { "component": true }`. The proxy runs the package's bin with Node, without a shell, passing every argument (including `--help`), stdio and the exit code through: `jeeves runner ...` runs `jeeves-runner ...`.

### Install and update

OpenClaw must already be installed; `jeeves` checks for it and never installs it. `jeeves install`:

1. Renders the SOUL.md/AGENTS.md managed blocks (your content outside the markers is kept) and the core config if it's missing. It never writes TOOLS.md, HEARTBEAT.md, anything under `skills/` or the spec templates (those ship with the `jeeves-specs` skill in this package's `skills/general/`).
2. For each plugin (default: `runner`, `watcher`, `server`, `meta` at `latest`), resolves an exact version with `npm view`. A plugin is skipped in step 3 when that exact version is already installed. The CLI reads OpenClaw's install records once with `openclaw plugins inspect --all --json` (no plugin code is loaded) and skips a plugin only if its record has `source: "npm"`, names the same package, and records the same version, and the loaded plugin reports that version too. A v0.x path install, a leftover legacy copy, or any record it cannot read means a reinstall. `--force-reinstall` always reinstalls.

   Then it writes, with **one** `openclaw config set --batch-file <file>` call before any install, every plugin's config (`plugins.entries.<id>.config.<key>`: `configRoot`, `apiUrl` and any other value the CLI resolves, see [Plugin config](#plugin-config); a consumer plugin's secrets come after the install, see [Consumer config](#consumer-config)) and `plugins.entries.<id>.hooks.allowConversationAccess: true` for plugins that [declare conversation hooks](#declaring-conversation-hooks). With a running gateway, `openclaw plugins install` activates the plugin at once, and the plugins read their config (e.g. `configRoot`) and hook policy at registration: anything written afterwards is too late, and a manifest default (the watcher's `configRoot`) would win. `plugins.entries` is also the only source CLI contexts such as `openclaw doctor --lint` see (they don't have `JEEVES_CONFIG_ROOT`). One batch for all plugins matters because every config write and every install makes a running gateway hot reload, and OpenClaw 2026.9.6 stalls the gateway for 20-30 s on each reload ([openclaw/openclaw#159698](https://github.com/openclaw/openclaw/issues/159698)); this way each plugin costs one reload (its install) instead of two. When nothing is installed, a migration sweep (`openclaw plugins inspect --all --json`; its output is not shown and a failure is only logged) runs first. Every batch file is created owner-only in a fresh temp directory (mode `0600` in a `0700` directory on Linux/macOS; on Windows the directory ACL is reduced to the current user with `icacls`) and deleted afterwards, so no value, secret or not, appears on a command line. Every write targets a leaf path, so unrelated keys are kept. `plugins.installs` is never written.

3. Runs `openclaw plugins install npm:<pkg>@<version> --pin --accept-capabilities --force` for each plugin not already installed at its version, each followed by a migration sweep (see below). `--force` is required for any non-ClawHub source, and it also overwrites an existing install, which is how updates land.

   Before the first install, the CLI probes for a running gateway once with `openclaw gateway status --require-rpc`. If one answers, it waits before every install until the gateway answers that probe again (after the config batch it pauses 3 s first, so that write's reload has started), because hot reloads stack. If an install exits non-zero with a lost gateway connection (`1006`, `gateway closed`, or the transient `upgrade is unfinished` warning), the gateway usually finishes the install a few seconds later, so the CLI doesn't fail at once: it waits for the gateway to answer, then checks `openclaw plugins list --json` for the plugin, enabled, at the requested version. If that holds, it logs a warning and continues. Otherwise it fails, naming the plugin and what it saw (gateway not answering, plugin missing, wrong version, disabled). Each wait uses 2 s, 4 s, 8 s, then 15 s steps and gives up after 3 minutes. Any other install failure (an npm 404, an unknown version, ...) fails at once.

4. For a plugin that declares [consumer config](#consumer-config), checks that its installed `openclaw.plugin.json` declares each secret field, then writes those secrets to its plugin config in one more batch. Then removes any legacy `<openclaw dir>/extensions/<id>` copy left by the v0.x installer, but only if its `package.json` names the expected package.

   OpenClaw can refuse to edit a plugin's config until it finishes that plugin's data/settings upgrade (`Plugin "<id>" data/settings upgrade is unfinished: ... has not converged`). This happens when the gateway started with `plugins.entries.<id>` configured before the package was installed (for example after an earlier failed run): OpenClaw records a pending migration for that plugin, installing it does not clear the record, and a refused `openclaw config set` doesn't either. OpenClaw resolves such records in the startup preflight of ordinary CLI commands (not `config`, and not `plugins list`), which is why a sweep runs `plugins inspect` right after each install. The config batch goes through a retry: only that refusal is retried: the sweep runs again, then the same batch file is resubmitted after 2s, 4s, 8s, 16s, then every 30s, for up to 120s of waiting in total, with one log line per retry. If the plugin still hasn't converged, the command fails and names the plugin; wait and rerun it (the writes are idempotent). Any other error fails at once. The `openclaw config unset` repairs after an uninstall follow the same rule. A dry run never retries.

5. Runs the OpenClaw dist patch step (the same as `jeeves patch-openclaw`, below). `--content-only` and `--skip-patch` skip it.
6. Wires the shipped skills (`jeeves skills install`, below), passing `--managed` or `--self-hosted` through. `--content-only` skips it.
7. Reports the size of each workspace bootstrap file (AGENTS.md, SOUL.md, IDENTITY.md, USER.md, BOOTSTRAP.md, MEMORY.md) against OpenClaw's truncation limits (`agents.defaults.bootstrapMaxChars`, default 20,000 per file; `bootstrapTotalMaxChars`, default 60,000 in total; 4,000 for USER.md), splitting AGENTS.md and SOUL.md into the Jeeves block and your own content. A file at 90% of its limit is a warning; `--strict` makes any warning a non-zero exit.

Plugin specs can be short (`watcher`, `watcher@1.2.3`, `runner@^1`) or full (`@karmaniverous/jeeves-watcher-openclaw@1.2.3`). Only `@karmaniverous/jeeves-*-openclaw` packages are accepted. `--content-only` skips the plugins.

`jeeves update` runs steps 2 to 6 for the named packages, or for every Jeeves plugin that has a `plugins.entries` record, at `latest`. It takes the same plugin options as `jeeves install` (including `--plugin-config` and `--force-reinstall`) and fills in missing plugin config with the same precedence: existing values are kept unless you pass them, and a missing required value fails the command before anything changes.

`jeeves uninstall` removes the SOUL.md/AGENTS.md managed blocks (and any legacy TOOLS.md block) and the core `config.schema.json`, then runs `openclaw plugins uninstall <id> --force` for every Jeeves plugin that has a `plugins.entries` record (the plugins are useless without the rest of the platform). If OpenClaw is not installed at all, the plugin and skills steps print "OpenClaw not installed; skipped" and exit 0 (and `jeeves status` reports skills as skipped). SOUL.md and AGENTS.md are rewritten atomically. OpenClaw leaves `plugins.entries.<id> = { enabled: false }` behind and can delete `plugins.load`, so the CLI then unsets the leftover entry and restores `plugins.load` from its value before the uninstall. A consumer plugin's slice of its parent's config stays too, and the CLI names each one it leaves (`consumers.<id>` and its file). The core `config.json` is left in place, and so is everything under `skills/` and `jeeves-core/templates/`: neither install nor uninstall touches them (skills and templates written by v0.x stay where they are).

With the gateway running, OpenClaw applies plugin changes live, and the CLI says so ("Plugin changes were applied live ...; no restart needed"). When a change wasn't applied live, and after OpenClaw dist patches (which load at startup), the CLI tells you to restart the gateway. It never restarts it itself, because it can't know how you run it (console, service, container). There is no `--restart` option.

### Skills

`@karmaniverous/jeeves` ships its skills in three folders under `skills/`, grouped by where a skill can run:

- `skills/general/` (`jeeves-aws-ssm`, `jeeves-coding`, `jeeves-platform`, `jeeves-pull-requests`, `jeeves-specs`) needs only a shell, git and GitHub, so the Claude plugin ships the same folder.
- `skills/openclaw/` (`jeeves-cli`, `jeeves-session-model-verification`, `jeeves-session-status-peek`) needs an OpenClaw host.
- `skills/self-hosted/` (`jeeves-onboarding`) is for instances not managed by jeeves-tools.

`jeeves skills install` adds each folder it wires to OpenClaw's `skills.load.extraDirs`, so OpenClaw loads them in place from the installed package and `npm update -g` refreshes them; nothing is copied into the workspace. OpenClaw searches such a folder only 2 levels deep, so a skill sits at `<folder>/<skill>/` or one grouping folder below.

- `--managed` wires `skills/general/` and `skills/openclaw/`; `--self-hosted` also wires `skills/self-hosted/`. With neither, the mode follows the current wiring, and a fresh install is self-hosted, so re-running never switches modes.
- `install` edits only this package's entries (exact match), replaces entries left behind under an old global `node_modules` and the 0.15 entries (`skills/`, `skills-self-hosted/`), and keeps everything else in order. `uninstall` removes exactly this package's entries.
- `status` shows the mode, each folder as wired, missing or stale, the skills each provides, and every other skill source holding a skill with the same name: the workspace `skills/` and `.agents/skills/`, `~/.agents/skills`, OpenClaw's managed `skills/` and each agent's workshop skills (all of which outrank `extraDirs`, so they shadow the package's copy), and, at the same level (a collision rather than shadowing), any other `extraDirs` entry and every enabled plugin's skills (read from OpenClaw's generated `<state dir>/plugin-skills/` index). OpenClaw's own bundled skills aren't checked. It only reports.
- No prompts: changes apply directly; `--dry-run` previews the exact `openclaw config` commands.
- `jeeves install` and `jeeves update` run `skills install`, `jeeves uninstall` runs `skills uninstall`, and `jeeves status` includes `skills status`.
- After switching Node versions, `status` shows the folders as stale (still wired under the old Node's global `node_modules`). Reinstall the package globally under the new Node and run `jeeves skills install` to rewire them. `jeeves install --content-only` skips the skills step, so it doesn't rewire them.

### OpenClaw dist patches

`jeeves patch-openclaw [--dry-run]` applies Jeeves' post-install patches to the installed OpenClaw `dist` (today only `tool-order`). Run it after every OpenClaw upgrade; `jeeves install` and `jeeves update` run it too (`--skip-patch` to opt out). Each patch finds its site by content, so it doesn't depend on chunk names. It is idempotent (`already patched` counts as success). It reports `upstream-fixed`, also a success, when OpenClaw no longer needs the patch: for `tool-order`, when OpenClaw's own order already lists the watcher tools ahead of `grep` in an arrangement this patch didn't write. One failing patch doesn't stop the others. If a patch site isn't found (for example on an OpenClaw version that builds its tool order in a new way), the patch reports `not-found` (`patch site not found in any file`) and the command exits non-zero without guessing. `tool-order` is tested on OpenClaw 2026.9.6 (a `toolOrder` array), 2026.9.37 and 2026.11.34 (the order comes from the keys of the core tool summaries, 2026.9.33 and later). On a version whose order comes from somewhere else, `install`/`update` exit non-zero; pass `--skip-patch` on such hosts. Before writing, it checks the dist files are writable by the current user and fails naming the path and user otherwise; run it as the user who owns the OpenClaw install. It never restarts the gateway: after a live run that changed the dist it prints the restart notice.

### Plugin config

The plugins read their settings from `plugins.entries.<id>.config` in `openclaw.json`, and most of them refuse to start without `configRoot`. `jeeves install` and `jeeves update` write these values:

| Plugin | Key | Required | Default | Option |
| --- | --- | --- | --- | --- |
| all four | `configRoot` | yes | `JEEVES_CONFIG_ROOT` or `jeeves.config.json` `core.configRoot`, if set | `-c, --config-root <path>` |
| `jeeves-runner-openclaw` | `apiUrl` | no | `http://127.0.0.1:1937` | `--runner-api-url <url>` |
| `jeeves-watcher-openclaw` | `apiUrl` | no | `http://127.0.0.1:1936` | `--watcher-api-url <url>` |
| `jeeves-server-openclaw` | `apiUrl` | no | `http://127.0.0.1:1934` | `--server-api-url <url>` |
| `jeeves-meta-openclaw` | `apiUrl` | no | `http://127.0.0.1:1938` | `--meta-api-url <url>` |

For each key, the first of these wins:

1. the CLI option;
2. `--plugin-config <file.json>`;
3. the value already in `openclaw.json`;
4. the default.

An existing value is never overwritten unless you pass it explicitly. If a required value has no source, the command fails before it writes anything and lists the missing options. `configRoot` is written as an absolute path.

The `--plugin-config` file has the same shape as the options, plus a section per consumer plugin for its secrets (see [Consumer config](#consumer-config)):

```json
{
  "configRoot": "/srv/jeeves/config",
  "watcher": { "apiUrl": "http://127.0.0.1:1936" },
  "jeeves-server-openclaw": { "pluginKey": "<seed>" }
}
```

Unknown keys are rejected (every plugin's `configSchema` sets `additionalProperties: false`); a key other than `configRoot`, a component name or a Jeeves plugin id is an error. A file is a better place for a secret than the command line, where it lands in your shell history.

Secrets are never printed and never passed on a command line. `openclaw` receives them in the owner-only batch file described above. The dry run, logs and error messages show `<redacted>` in their place.

#### Consumer config

A plugin can own a slice of its parent component's config (`consumers.<plugin id>` in `{configRoot}/jeeves-<parent>/config.json`), declared in its own `package.json` as `jeeves.consumerConfig`. `jeeves install` and `jeeves update` read the declaration with `npm view <pkg>@<version> jeeves.consumerConfig --json` for the exact version they install; a plugin that declares nothing reads and writes nothing. For a declaring plugin they fill the declared defaults where the slice has none, keep each declared secret equal on both ends (the slice field and the plugin's config field), record the secret fields in the slice's `$secrets`, check the slice against the declared JSON Schema, and write only that slice. An update whose existing slice no longer matches the new schema writes nothing and fails, naming the field; fields the new version no longer declares stay, with a notice. See the [consumer config guide](guides/consumer-config.md) for the declaration, the supported schema keywords and the parent side.

| Slice field | Plugin field | Result |
| --- | --- | --- |
| set | not set | the plugin gets the slice's value |
| set | same value | nothing to write |
| set | different value | fails before any change, unless you pass a value |
| not set | set | the plugin's value is copied into the slice |
| not set | not set | a new random 256-bit hex seed is generated and written to both ends |
| a `${VAR}` reference (or not a string) | set, or passed | only the plugin side is written (or kept), with a warning; the slice field is never overwritten |
| parent config missing, or the slice field a `${VAR}` reference | not set | fails before any change (a generated value could not be synced) |
| parent config not a JSON object | set, nothing passed | nothing changes, with a warning; otherwise fails |

A value passed under the plugin's own section of `--plugin-config` (`{ "<plugin id>": { "<plugin field>": "<seed>" } }`) is written to both ends; it is how you resolve a conflict. A missing parent config is never created: the plugin side is written with a warning.

The slice is written first, before any `openclaw` command: under the file's `config.json.lock`, the CLI re-reads the file and writes nothing if the slice changed since the plan. The lock serializes `jeeves` runs; a service's own config apply doesn't take it, so avoid applying the parent's config while `jeeves install` or `update` runs. It copies the file to `config.json.bak-<UTC timestamp>` beside it, then replaces it atomically (temp file + rename, original file mode kept). Only `consumers.<plugin id>` changes; key order, indentation, line endings and the final newline are kept. The parent reads the file with `JSON.parse`, so it cannot contain comments. The secrets reach the plugin config only after the install, once the installed `openclaw.plugin.json` is checked to declare each secret field in its `configSchema` (under `--dry-run` this check is skipped and says so). If the install or the check fails, the command fails and the slice stays; re-run it, the writes are idempotent. Restart the parent afterwards; the CLI tells you so and never restarts it.

jeeves 0.13 removed `--server-plugin-key` and `server.pluginKey`: `jeeves-server-openclaw` 3.17 declares its key as consumer config. An older `jeeves-server-openclaw` declares nothing, so the CLI warns that it doesn't manage its key and writes nothing to the server's config for it; keep such a host on the 0.12 CLI until `jeeves` and `jeeves-server*` are aligned. The old `keys._plugin` stays in the server's config.

### Dry run and failures

Every mutating command takes `--dry-run`. A dry run prints what it would write (each managed block and the core config if it is new), the plugin config, the exact `openclaw` commands, and the content of each batch file. It runs only read-only queries (`openclaw --version`, `openclaw config get plugins --json`, `openclaw plugins inspect --all --json`, `npm view`, plus the startup `npm ls -g` above):

```text
$ jeeves install watcher --dry-run
…
  @karmaniverous/jeeves-watcher-openclaw@0.16.0 (legacy copy found; conversation hooks: before_prompt_build)
…
[dry-run] openclaw config set --batch-file <private temp file>
[dry-run]   batch file content: [{"path":"plugins.entries.jeeves-watcher-openclaw.hooks.allowConversationAccess","value":true}]
[dry-run] openclaw plugins install npm:@karmaniverous/jeeves-watcher-openclaw@0.16.0 --pin --accept-capabilities --force
[dry-run] openclaw plugins inspect --all --json (lets OpenClaw clear pending plugin migrations)
[dry-run] remove legacy plugin copy: /home/jeeves/.openclaw/extensions/jeeves-watcher-openclaw
```

With plugin config and consumer config (fresh box, `--config-root` passed, a server plugin version that declares its key as consumer config, and a server config without that slice, so a key is generated for both ends):

```text
$ jeeves install server --config-root /srv/jeeves/config --dry-run
…
  @karmaniverous/jeeves-server-openclaw@3.17.0 (consumer of server)
…
Plugin config:
  jeeves-server-openclaw.configRoot = "/srv/jeeves/config" (option; write)
  jeeves-server-openclaw.apiUrl = "http://127.0.0.1:1934" (default; write)
  jeeves-server-openclaw.pluginKey = <redacted> (generated; write)
  consumers.jeeves-server-openclaw: key (secret) (/srv/jeeves/config/jeeves-server/config.json; values not shown; write)
…
[dry-run] set in /srv/jeeves/config/jeeves-server/config.json (values not shown; backup /srv/jeeves/config/jeeves-server/config.json.bak-<timestamp> first, then atomic write):
[dry-run]   consumers.jeeves-server-openclaw: key (secret)
[dry-run] openclaw config set --batch-file <private temp file>
[dry-run]   batch file content: [{"path":"plugins.entries.jeeves-server-openclaw.config.configRoot","value":"/srv/jeeves/config"},{"path":"plugins.entries.jeeves-server-openclaw.config.apiUrl","value":"http://127.0.0.1:1934"}]
[dry-run] openclaw plugins install npm:@karmaniverous/jeeves-server-openclaw@3.17.0 --pin --accept-capabilities --force
[dry-run] openclaw plugins inspect --all --json (lets OpenClaw clear pending plugin migrations)
[dry-run] check jeeves-server-openclaw's openclaw.plugin.json configSchema declares pluginKey (after install; skipped under --dry-run)
[dry-run] openclaw config set --batch-file <private temp file>
[dry-run]   batch file content: [{"path":"plugins.entries.jeeves-server-openclaw.config.pluginKey","value":"<redacted>"}]
```

A live run stops at the first failing step. A non-zero exit from any `openclaw` or `npm` command makes `jeeves` exit 1 and print the command and its error output. Commands are spawned with an argument vector and no shell, so the same invocation works on Linux, macOS and Windows.

Plugin config is written in one batch before the installs, so until each plugin is installed OpenClaw warns about it ("stale config entry", "data/settings upgrade is unfinished"). `jeeves` hides exactly those expected warnings, for plugins the run has not installed yet, and prints one note instead. Every other warning is shown, and a failed command's error includes its full output.

The OpenClaw directory follows OpenClaw's own resolution: `OPENCLAW_STATE_DIR`, else the directory of `OPENCLAW_CONFIG_PATH`, else `~/.openclaw`.

### New box

1. Install OpenClaw and make sure `openclaw --version` works for the user that runs the gateway.
2. Install and configure the Jeeves services you use (runner, watcher, server, meta), each with its config under one platform config root, for example `/srv/jeeves/config/jeeves-server/config.json`.
3. `npm install -g @karmaniverous/jeeves`
4. `jeeves install --config-root /srv/jeeves/config --dry-run`. Review the files, the plugin config and the exact `openclaw` commands. Add `--<component>-api-url` options if a service is not on its default port.
5. `jeeves install --config-root /srv/jeeves/config`
6. Restart the gateway if `jeeves` asks you to. It does so only when OpenClaw did not report every plugin change as applied live by the running gateway (`Applied in Gateway generation <n>`). Restart a parent service (e.g. jeeves-server) if `jeeves` reports it updated its config. `jeeves` never restarts either.

### Remote use (jeeves-tools)

jeeves-tools is not part of the open-source stack. It drives the same CLI over SSH as the instance's service user, with fleet-pinned versions:

```bash
ssh jeeves@<instance> 'source ~/.nvm/nvm.sh; npm install -g @karmaniverous/jeeves@<ver>'
ssh jeeves@<instance> 'source ~/.nvm/nvm.sh; jeeves install runner@<v> watcher@<v> server@<v> meta@<v> --config-root <root> --dry-run'
ssh jeeves@<instance> 'source ~/.nvm/nvm.sh; jeeves install runner@<v> watcher@<v> server@<v> meta@<v> --config-root <root>'
ssh jeeves@<instance> 'source ~/.nvm/nvm.sh; jeeves update @karmaniverous/jeeves-runner-openclaw@<v>'
```

It should check the SSH exit code: `jeeves` exits non-zero on any failure. Re-running the same pinned `jeeves install` is idempotent: plugins already at the pinned version are not reinstalled, and only missing config is written.

### Status

`jeeves status` probes the four platform services, reports a health table, and prints a memory hygiene summary showing MEMORY.md character usage and budget utilization.

## Configuration

### Core Config

Core config at `{configRoot}/jeeves-core/config.json`:

```json
{
  "$schema": "./config.schema.json",
  "owners": ["jason"],
  "services": {
    "watcher": { "url": "http://127.0.0.1:1936" },
    "runner": { "url": "http://127.0.0.1:1937" },
    "server": { "url": "http://127.0.0.1:1934" },
    "meta": { "url": "http://127.0.0.1:1938" }
  }
}
```

### Workspace Config

Optional `jeeves.config.json` at the workspace root provides shared defaults for all CLI commands:

```json
{
  "$schema": "./jeeves.config.schema.json",
  "core": {
    "workspace": "/path/to/workspace",
    "configRoot": "/path/to/config",
    "gatewayUrl": "http://localhost:3000"
  },
  "memory": {
    "budget": 20000,
    "warningThreshold": 0.8
  }
}
```

Precedence: **CLI flags → environment variables → `jeeves.config.json` → defaults**. Run `jeeves config` to see the effective resolved values with provenance tracking (which source each value came from).

### Workspace Config API

- **`loadWorkspaceConfig(workspacePath)`** — loads and validates `jeeves.config.json` via Zod. Returns `undefined` silently if the file is missing; logs a warning and returns `undefined` if the file is corrupt or fails validation.
- **`resolveConfigValue(flagValue, envValue, fileValue, defaultValue)`** — resolves a single config key through the precedence chain (flag → env → file → default) with provenance tracking.
- **`buildEffectiveConfig(options)`** — resolves all config keys and returns the full effective config with per-key provenance.
- **`generateWorkspaceJsonSchema()`** — generates a JSON Schema for IDE autocomplete in `jeeves.config.json`.

## Memory Hygiene

MEMORY.md has a character budget (default: 20,000 characters). The `analyzeMemory()` function tracks:

- **Character count and usage percentage** — warns at 80% of budget (configurable via `warningThreshold`)

Memory hygiene is reporting-only. Core does not auto-delete content (Decision 42). Size pressure is the right signal for curation.

## Deprecated

Marked `@deprecated` in 0.8.0 and removed in 4.0.0:

- `parseArgs`, `getArg`: use `parseRunnableArgs`.
- `getChannelWorkspace`: no remaining consumer.

<!-- TYPEDOC_EXCLUDE -->

## Documentation

- [Platform Overview](https://docs.karmanivero.us/jeeves/documents/Platform_Overview.html) — architecture, components, design philosophy
- [Managed Content System](https://docs.karmanivero.us/jeeves/documents/Managed_Content_System.html) — static content, markers, budgets, `jeeves install`
- [Migrating to 0.15](guides/migrating-to-0.15.md) — nothing to migrate: plugin tools take `/mcp`'s tool settings (`timeoutMs`, `defaults`, `fixed`), defaulted fields are optional tool parameters at every depth, and the tool naming rule
- [Migrating to 0.14](guides/migrating-to-0.14.md) — nothing to migrate: `allowedOrigins: '*'` on `/mcp` for bearer-only endpoints, and an OAuth 2.0 `oauth2` scheme in the OpenAPI document
- [Migrating to 0.13](guides/migrating-to-0.13.md) — for jeeves-server, the narrowed `/mcp` credential headers and consumer config in place of `--server-plugin-key`; for every component, the `^0.13.0` range and what to adopt (`redactConfig`, the service CLI's `catalog` option, `/content`)
- [Migrating to 0.10](guides/migrating-to-0.10.md) — Fastify's standard error body for every catalog error: 400, 500 and config handler bodies, the client's `code` and `message`, and (since the #167 change) errors trusted by definition (`defineError`), plugin errors to map, and the hook-failure fallback
- [Migrating to v1](guides/migrating-to-v1.md) — what was removed and what replaces it
- [Migrating to 0.8](guides/migrating-to-0.8.md) — the endpoint catalog, new plugin options, behaviour corrections and deprecations
- [Adopting the Endpoint Catalog](guides/endpoint-catalog.md) — catalog, routes, OpenAPI, client and plugin tools, step by step
- [Markdown Content](guides/content.md) — content in `.md` files, its layers, `markdownPlugin`, the `.md` types, `composeMarkdown`, `renderSkill` and `platformContent`
- [Consumer Config](guides/consumer-config.md) — a plugin's slice of its parent's config: the declaration, supported schema keywords, secrets, `--plugin-config`, and `consumersSchema` for parents
- [Migrating to 0.7](guides/migrating-to-0.7.md) — `patch-openclaw`, `jeeves skills`, the bootstrap size report, hoisted script helpers and the fetch timeout
- [Building a Component](https://docs.karmanivero.us/jeeves/documents/Building_a_Component.html) — the component pattern (packages, catalog, errors, config and redaction, auth, content, plugin, service CLI, MCP, gates), then the OpenClaw plugin step by step
- [API Reference](https://docs.karmanivero.us/jeeves) — types, functions, constants

<!-- /TYPEDOC_EXCLUDE -->

## Genesis

> _my ultimate fate_<br> _is to participate in_<br> _my own genesis_
>
> _#karmic #haiku_

---

Built for you with ❤️ on Bali! Find more great tools & templates on [my GitHub Profile](https://github.com/karmaniverous).

Need a team that builds like this? [John Galt Services](https://johngalt.id) gets it done fast, right, and for less than you'd expect.
