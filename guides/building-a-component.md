---
title: Building a Component
---

# Building a Component

This guide is for component authors. Its first part, [The component pattern](#the-component-pattern), is what a Jeeves component is built from: its packages and what each one holds, from the catalog to the gates. The second part, from [Prerequisites](#prerequisites) on, walks through the OpenClaw plugin: a standard OpenClaw plugin that uses `@karmaniverous/jeeves` for settings resolution, tools, always-in-context rules, and lifecycle hygiene.

Plugins do **not** write workspace files. Static platform content (the SOUL/AGENTS managed blocks) is rendered only by `jeeves install`; live state is served by your plugin's tools. Upgrading? See [Migrating to 0.13](migrating-to-0.13.md) and, for older moves, [Migrating to v1](migrating-to-v1.md) and [Migrating to 0.7](migrating-to-0.7.md) (including the `fetchJson`/`postJson` timeout).

## The component pattern

A component (`<c>` below, e.g. `watcher`) follows the same pattern as jeeves-watcher, jeeves-meta, jeeves-runner and jeeves-server. Core supplies the mechanics (describing, routing, validating, forwarding, mapping); every decision stays with the component: who may call a route, what a tool exposes, what is confirmed before a destructive action and what a config value means. Each item below names the core API that serves it and the guide with the detail.

### 1. Packages

| Package | Holds |
| --- | --- |
| `<c>-core` | The catalog, schemas, error codes and statuses, the config schema; the component's common content parts (always-on rules, the core of its guide) |
| `@karmaniverous/jeeves-<c>` (the service) | The Fastify app, the descriptor, the service CLI, `/mcp` |
| `<c>-sdk` | A typed client (`createCatalogClient`) |
| `<c>-openclaw` | The OpenClaw plugin |
| `<c>-mcp` (optional) | The MCP tool selection, and content parts every MCP-based delivery shares (the service's `/mcp` and a Claude plugin) |
| `<c>-claude` (optional) | A Claude plugin, its skill built from the `-mcp` and its own parts |

### 2. Depending on core

Every package depends on `@karmaniverous/jeeves` as a regular dependency (not peer, not dev), with the **same version spec** in each: pinned to a minor while core is 0.x, to a major after. A caret range does both: `^0.13.0` admits only 0.13 patches, `^4.0.0` only 4.x. Each package imports only the entry points it needs:

| Package | Entry points |
| --- | --- |
| `core` | root, `/catalog` (and `/openapi` in build scripts; `/content` for its parts) |
| `sdk` | `/catalog` only |
| service | root, `/fastify` (and `/mcp`; `/mcp/testing` in its tests) |
| `openclaw` | root, `/catalog` |
| a package that bundles `.md` parts | `/build` (`markdownPlugin`, build and test configs only), `/markdown` (types) |

Heavy dependencies are optional peers of the entry point that needs them (`fastify` for `/fastify`, types only; `zod-openapi` for `/openapi`; `@modelcontextprotocol/server`, and `fastify` types, for `/mcp`; `@modelcontextprotocol/client` for `/mcp/testing`); the root, `/catalog` and `/content` need none, and `/catalog` and `/content` are browser-safe. Use one copy of Zod (`npm ls zod`).

### 3. Catalog

One `defineCatalog`, including `standardEntries`, in `<c>-core`: the component's HTTP contract, defined once. Every surface is derived from it: routes and their validation (`registerCatalogRoutes`), the client (`createCatalogClient`), the OpenAPI document (generated, committed, drift-tested, served by `registerOpenApiRoute`), plugin tools (`createPluginToolset` with the plugin's `tools` selection, or custom tools from `catalogToolDefinition`) and `/mcp`. Nothing plugin- or client-specific lives in the catalog: selections and overrides live with the surface. Only `/openapi.json` and browser routes sit outside it. See [Adopting the Endpoint Catalog](endpoint-catalog.md).

### 4. Errors

`defineError` classes with `<C>_*` codes and statuses from the error table in `<c>-core`, and `registerErrorHandlers` on the app (both from `/fastify`). No hand-built error bodies. See [Errors](endpoint-catalog.md#errors).

### 5. Config and redaction

- A Zod config schema in `<c>-core`, shared by the service and the plugin; `${VAR}` references resolved with `substituteEnvVars`.
- The standard handlers, `createStatusHandler`, `createConfigQueryHandler` and `createConfigApplyHandler`, fitted to the standard entries with `standardHandlers`. The service reloads in the descriptor's `onConfigApply`.
- **`GET /config` never returns a secret.** Keep secrets as strings (redaction replaces string values only) and pass `redact: { paths }` to both config handlers (dot paths, `*` for one segment, e.g. `keys.*.key`); the query handler redacts before applying `?path=`, and an apply that writes the marker back is refused. `redactConfig` is the same helper for any other response. It returns the config as JSON sees it (a `Date` becomes its string), and the marker is `REDACTED` (`'[REDACTED]'`). An allow-list projection may stay where it is stricter.
- **Consumers.** A plugin that extends the component owns a slice of its config: add `consumers: consumersSchema.optional()` to the config schema once, store slices without interpreting them, and act only on kinds you have opted into. Fields a slice lists in `$secrets` are always redacted. See [Consumer Config](consumer-config.md).

### 6. Auth

The catalog declares each entry's `auth`; the component enforces it, normally in an `onRequest` hook on the catalog scope that fails closed for anything not in the catalog. `auth` describes, it doesn't protect. A component with no auth declares `'none'` and binds to localhost. `/mcp` takes a required `authenticate` front door, and forwards to its tools only the credential headers they declare.

### 7. Descriptor

One `JeevesComponentDescriptor` in the service, validated with `jeevesComponentDescriptorSchema` ([Step 4](#step-4-describe-the-component)). The plugin builds a stub (placeholder config schema, a `run` that rejects) only to feed `createPluginToolset`; its `startCommand` matches the service's.

### 8. Content in layers

Documents an assistant reads (always-on rules, a skill, MCP instructions) are `.md` parts, never TypeScript, at the layer that shares them: platform-wide parts from `@karmaniverous/jeeves` (`platformContent`), the component's common parts in `<c>-core`, delivery-specific parts in the delivering package (`<c>-mcp`, `<c>-claude`, `<c>-openclaw`, the service), and parts maintained outside any component from content packages. Each delivering package assembles what it delivers from the layers it needs (`composeMarkdown`, `composeContent`, `renderSkill`). A document is one recipe, evaluated at runtime by a long-running delivery (`/mcp`, prompt context), so it follows installed package updates, and at build into a plugin's files. See [Markdown Content](content.md).

### 9. Plugin

A thin HTTP client: every tool calls the service through the SDK or the toolset. Its settings (`apiUrl`, `configRoot`, any key) are plugin config, read with `resolvePluginSetting`; a secret it shares with its parent is declared once as consumer config, and `jeeves install` keeps both copies equal. It never reads the service's files. The steps from [Prerequisites](#prerequisites) on walk through it.

### 10. Service lifecycle

`createServiceCli(descriptor, { catalog })` plus `customCliCommands`, the default port from core, and the `<c>_service` tool from the toolset. With `catalog`, `status`, `config` and `config apply` call the service through the catalog client, each taking `--api-key` when its own entry declares auth (see [The service CLI](endpoint-catalog.md#the-service-cli)), so a component needs no replacement `config` commands to send a credential. The `apiKey` option keeps an existing CLI contract (its flag, variable, a config-file key source, a 401/403 hint); see [Migrating to 0.13](migrating-to-0.13.md).

**What they print.** With `catalog`, each command prints the entry's **schema-parsed** response, not the raw body. `standardEntries`' `status` response names `name`, `version`, `uptime`, `status` and `health`, and drops any other top-level key: a component's own fields belong inside `health`, which keeps every field by default. A `healthSchema` (`standardEntries('<c>', { auth, healthSchema })`) types `health`; make it loose (`z.looseObject`) or name every field, because a plain `z.object` drops the fields it doesn't name. The `config` and `configApply` response schemas are loose, so their output is unchanged. Without `catalog`, output is the raw body, as before 0.13.0.

### 11. MCP

The service calls `registerMcpEndpoint` (from `/mcp`) with a tool selection, `authenticate`, and instructions and skill text assembled from content (a function evaluating a recipe, so an updated part is served with no restart). A destructive entry refuses an unconfirmed call with an error (jeeves-server: 428 `<C>_CONFIRMATION_REQUIRED`), never a 2xx that did nothing, and previews only on an explicit `dryRun: true`; the instructions carry `platformContent.destructiveConfirmation`. A `text/markdown` entry's tool result is the body unchanged, so a guide tool, its route and the skill resource give identical text. A public endpoint that only takes a bearer token, and sends CORS without credentials if any, can pass `allowedOrigins: '*'` so browser-hosted clients reach it; keep the default (localhost) otherwise. Test the endpoint with `@karmaniverous/jeeves/mcp/testing` (`rpcTo`, `mcpClient`, `textOf`). See _MCP endpoint in `service`_ in [Adopting the Endpoint Catalog](endpoint-catalog.md).

### 12. Gates

`lint`, `knip`, `typecheck` and `test` in every package; the shared npm pack check; the OpenAPI drift test; wire and tool-surface snapshot tests. Core, for its part, proves each release on its packed tarball against the released components before it ships, so a core minor never breaks them.

## Prerequisites

- An OpenClaw plugin project (TypeScript, ESM) with an `openclaw.plugin.json` manifest
- A Jeeves service with an HTTP health endpoint (`/status` or `/health`)
- `@karmaniverous/jeeves` installed as a dependency (not peer, not dev)

## Step 1: Add the Dependency

```bash
npm install @karmaniverous/jeeves
```

Each plugin bundles its own copy of the library. Importing it registers no process signal handlers and starts no timers.

## Step 2: Resolve Workspace and Settings

Use the Plugin SDK's resolution helpers to bootstrap paths and configuration from the OpenClaw gateway's `api` object:

```typescript
import {
  resolveWorkspacePath,
  resolvePluginSetting,
} from '@karmaniverous/jeeves';

const PLUGIN_ID = 'jeeves-watcher-openclaw';

// Resolve the agent workspace:
//   api.config.agents.defaults.workspace → ctx.workspaceDir (when passed)
//   → OpenClaw's default workspace.
// Never the plugin root. Pass a hook or tool-factory ctx where you have one.
const workspacePath = resolveWorkspacePath(api);

// Resolve a plugin setting (three-step fallback):
//   plugin config → environment variable → default value
const apiUrl = resolvePluginSetting(
  api,
  PLUGIN_ID,
  'apiUrl',
  'JEEVES_WATCHER_URL',
  'http://127.0.0.1:1936',
);

const configRoot = resolvePluginSetting(
  api,
  PLUGIN_ID,
  'configRoot',
  'JEEVES_CONFIG_ROOT',
  'j:/config',
);
```

## Step 3: Initialize Core

Call `init()` once at startup before any other core library functions:

```typescript
import { init } from '@karmaniverous/jeeves';

init({ workspacePath, configRoot });
```

This caches the workspace and config root paths. All namespaced paths derive from these values:

- `{configRoot}/jeeves-core/` — core config
- `{configRoot}/jeeves-{name}/` — component-specific config

## Step 4: Describe the Component

The descriptor drives the service CLI, service manager, config handlers, and the standard plugin toolset:

```typescript
import {
  jeevesComponentDescriptorSchema,
  type JeevesComponentDescriptor,
} from '@karmaniverous/jeeves';

export const descriptor: JeevesComponentDescriptor =
  jeevesComponentDescriptorSchema.parse({
    name: 'watcher',
    version: pkgVersion,
    servicePackage: '@karmaniverous/jeeves-watcher',
    pluginPackage: '@karmaniverous/jeeves-watcher-openclaw',
    defaultPort: 1936,
    configSchema: watcherConfigSchema,
    configFileName: 'config.json',
    initTemplate: () => ({/* default config */}),
    startCommand: (configPath) => ['node', serviceEntry, '-c', configPath],
    run: async (configPath) => startService(configPath),
  });
```

`createPluginToolset(descriptor, { apiUrl })` returns the standard `{name}_status`, `{name}_config`, `{name}_config_apply`, and `{name}_service` tools. The second argument is required, so every plugin makes a conscious choice about its service URL. The HTTP tools call `apiUrl`; always pass the plugin's resolved `apiUrl`, or the tools fall back to `http://127.0.0.1:<defaultPort>` and hit the wrong service on an instance with custom ports. `apiUrl` can be a string or a resolver evaluated on every tool call, so it can be read lazily like `configRoot`:

```typescript
const tools = createPluginToolset(descriptor, {
  apiUrl: () =>
    resolvePluginSetting(
      api,
      PLUGIN_ID,
      'apiUrl',
      'JEEVES_WATCHER_URL',
      'http://127.0.0.1:1936',
    ),
});
```

An unset or empty `apiUrl` (or a resolver returning `undefined`) falls back to `http://127.0.0.1:<defaultPort>`; trailing slashes are stripped.

From 0.8.0 the toolset also takes:

- `catalog`: the component's endpoint catalog. The standard tools are then built from its `status`, `config` and `configApply` entries, with their real `auth`.
- `tools`: catalog entries to expose as tools (`true`, or `{ description?, inputAliases?, catalogMode?, defaults?, fixed?, timeoutMs? }`; the last three from 0.15.0), in catalog order. Requires `catalog`. A tool whose route answers only when slow work finishes sets its own `timeoutMs` (`triggerJob: { timeoutMs: 30 * 60_000 }`); the default is 120 s. See [Tool settings](endpoint-catalog.md#tool-settings).
- Tool names come from the catalog: `<name>_<entry name in snake_case>` (`triggerJob` → `runner_trigger_job`), with no override. To keep an old name for a release, register a copy of the tool under it yourself (`{ ...tool, name: 'runner_trigger' }`); core has no alias option.
- `auth`: the credential (`{ bearer }`, `{ header }`, `{ query }` or `{ cookie }`, each value a string or a lazy resolver), attached only to entries whose `auth` lists that kind. Without a `catalog` nothing is sent, as in 0.7.0.
- `api`: appends the descriptor's `customPluginTools(api)`. Duplicate tool names throw.

See [Adopting the Endpoint Catalog](endpoint-catalog.md).

The `{name}_service` tool uses `createServiceManager`. On Linux it manages an existing system unit in place: `install` is a no-op that reports the unit, and start/stop/restart run plain `systemctl`, authorized by the polkit rule jeeves-tools installs (no sudo; the gateway runs with `NoNewPrivileges`). `status` names the unit and scope it read. Without a system unit it uses a user unit and first checks for a user bus. The README's Service Management section has the details.

### Plugin config

Read settings from `plugins.entries.<id>.config` with `resolvePluginSetting` / `resolveOptionalPluginSetting`. `jeeves install` writes them. It writes only the keys in its registry (`src/cli/jeeves/plugins/pluginConfigSchema.ts`), because every Jeeves manifest `configSchema` sets `additionalProperties: false`. When you add a key, ship it in the manifest and add it to that registry in the same release: say whether it is required, give its default and name its CLI option. `configRoot` is shared by every plugin and comes from `--config-root`. A secret the plugin shares with its parent service (a key both ends must hold) is not a registry field: declare it in your plugin's `jeeves.consumerConfig` (see [Consumer Config](consumer-config.md)); the installer writes it to both ends and keeps them equal.

## Step 5: Register Tools

Use the Plugin SDK's result formatters and HTTP helpers to register tools with the OpenClaw gateway:

```typescript
import {
  ok,
  fail,
  connectionFail,
  fetchJson,
  postJson,
} from '@karmaniverous/jeeves';
import type { PluginApi } from '@karmaniverous/jeeves';

function registerTools(api: PluginApi): void {
  api.registerTool({
    name: 'watcher_search',
    description: 'Semantic search over indexed documents.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query text.' },
        limit: { type: 'number', description: 'Max results.' },
      },
      required: ['query'],
    },
    execute: async (_id, params) => {
      try {
        const data = await postJson(`${apiUrl}/search`, params);
        return ok(data);
      } catch (error) {
        return connectionFail(error, apiUrl, PLUGIN_ID);
      }
    },
  });
}
```

`fetchJson` and `postJson` abort after `DEFAULT_FETCH_TIMEOUT_MS` (120 s), so a service that accepts the connection but never answers can't hang a tool call. A tool whose call can legitimately take longer (an export, a synthesis run) passes its own limit, `postJson(url, body, { timeoutMs: 300_000 })`, or its own `signal` in `fetchJson`'s `init`, which always wins over the default.

## Step 6: Always-in-Context Rules

Keep the rules in your `core` package as a `.md` part (`content/rules.md`), never as a string in TypeScript, and put them on the descriptor as `promptRules` (and your skill's contents as `skill`), so the plugin and the service both reach them. `core`'s Rollup and Vitest configs bundle the part with `markdownPlugin`; see [Markdown Content](content.md). Core registers neither: the plugin passes `promptRules` to `registerPromptContext`, and its build writes `skill` as `SKILL.md` into the folder `openclaw.plugin.json` lists under `skills`.

```typescript
// <c>-core/src/content.ts
import promptRules from '../content/rules.md';

export { promptRules };
```

Rules the agent must see on every turn (e.g. "search before grepping") are injected with OpenClaw's `before_prompt_build` hook, returning `{ appendSystemContext }`:

```typescript
import { promptRules } from '@karmaniverous/jeeves-watcher-core';
import { registerPromptContext, type PluginApi } from '@karmaniverous/jeeves';

export default function register(api: PluginApi): void {
  registerPromptContext(api, { content: promptRules, priority: 10 });
  registerTools(api);
}
```

- Keep rules short and static. Put detail in your skill; put live numbers behind a tool.
- For dynamic text, pass a provider (`content: () => string | Promise<string>`). It is awaited on every prompt build (bounded by `timeoutMs`), so keep it fast: serve a value your plugin already holds rather than calling the network each time. Rules assembled from a recipe use `composeContent(recipe, { context: 'runtime', from: import.meta.url })` here: it re-reads a part only when its file changed.
- Never return `systemPrompt`: it replaces the entire system prompt. The helper's result type can't express it.
- **Required host config:** `plugins.entries.<id>.hooks.allowConversationAccess: true`. Without it OpenClaw skips the hook for non-bundled plugins (only a registration warning in the gateway log), and `--accept-capabilities` does not set it.
- **Declare the hook in `package.json`** so `jeeves install` / `jeeves update` grant that access. They grant it only to plugins that declare at least one conversation hook, because OpenClaw exposes no static list of the typed hooks a plugin registers:

  ```json
  {
    "jeeves": { "conversationHooks": ["before_prompt_build"] }
  }
  ```

  List every conversation hook you register (`before_prompt_build`, `llm_input`, `llm_output`, `agent_end`, …). A missing field means no grant; a field that is not an array of strings makes the install fail.

- **Check the declaration in a test.** An undeclared hook installs cleanly and then never runs, so fail the build instead:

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
      pluginConfig: { configRoot: '/tmp/cfg' }, // whatever register() reads
    });
    const pkg: unknown = JSON.parse(readFileSync('package.json', 'utf-8'));
    expect(validateConversationHooks(pkg, hooks)).toEqual([
      'before_prompt_build',
    ]);
  });
  ```

  `recordRegisteredHooks` runs `register(api)` with a recording `api.on` (and a no-op `registerTool`); `validateConversationHooks` throws unless `jeeves.conversationHooks` lists exactly the gated hooks you register.

## Step 7: Lifecycle Hygiene

`openclaw plugins inspect` and other CLI commands load your plugin and must exit on their own. So:

- Never call `process.on('SIGINT' | 'SIGTERM' | 'exit', …)` or depend on packages that do (e.g. `signal-exit` via `proper-lockfile`). Check with `npm ls signal-exit --omit=dev`.
- Start no timers or sockets at `register()` time unless they are tied to the plugin lifecycle:

```typescript
import { onPluginDispose } from '@karmaniverous/jeeves';

const timer = setInterval(poll, 60_000);
if (
  !onPluginDispose(api, 'watcher-poll', () => {
    clearInterval(timer);
  })
) {
  clearInterval(timer); // host has no lifecycle API: don't run background work
}
```

## Step 8: Config Query Handler (Service Side)

If your service exposes an HTTP API, use `createConfigQueryHandler` to add a `GET /config` endpoint with JSONPath support:

```typescript
import { createConfigQueryHandler } from '@karmaniverous/jeeves';

const handleConfigQuery = createConfigQueryHandler(() => myServiceConfig, {
  // From 0.13.0: never return a secret (redacted before any JSONPath).
  redact: { paths: ['apiKey', 'keys.*.key'] },
});

// In your HTTP server (e.g., Express, Fastify):
app.get('/config', async (req, res) => {
  const result = await handleConfigQuery({ path: req.query.path as string });
  res.status(result.status).json(result.body);
});
```

Callers can query the full config or filter with JSONPath:

- `GET /config` → full config document
- `GET /config?path=$.watch.roots` → matching results with count

With a catalog, don't wire the route by hand: pass the same handler to `standardHandlers` for `registerCatalogRoutes` ([pattern item 5](#5-config-and-redaction)).

## Step 9: Ship Your Skill

Skills ship inside the plugin package and are declared in the manifest (`openclaw.plugin.json`: `"skills": ["skills"]`). The plugin's build writes each `SKILL.md`: `renderSkill({ name, description, body })` with the body from `composeContent(recipe, { context: 'build', from: import.meta.url })`, so the skill and the service's `/mcp` deliver one recipe, and a missing part fails the build (see [Markdown Content](content.md)). Every `SKILL.md` needs `name` and `description` frontmatter or OpenClaw skips it; enforce that in a test:

```typescript
import { validateSkillFrontmatter } from '@karmaniverous/jeeves';

expect(() =>
  validateSkillFrontmatter(readFileSync(skillPath, 'utf-8')),
).not.toThrow();
```

## Installing

Plugins are installed and updated with the standard OpenClaw CLI; there is no plugin-specific installer. `jeeves install` / `jeeves update` run this for you, skip it when the exact version is already installed, and then write the hook grant and plugin config:

```bash
openclaw plugins install npm:@karmaniverous/jeeves-watcher-openclaw@<version> --pin --accept-capabilities --force
```

## Config Directory

Core derives your component's config directory from `configRoot`:

```typescript
import { getComponentConfigDir } from '@karmaniverous/jeeves';

const configDir = getComponentConfigDir('watcher');
// → '{configRoot}/jeeves-watcher'
```

The core config lives at `{configRoot}/jeeves-core/`.

## Testing Your Plugin

```typescript
import type { PluginApi, PromptBuildHandler } from '@karmaniverous/jeeves';
import { expect, vi } from 'vitest';

import register from './index.js';

const hooks: unknown[][] = [];
const api: PluginApi = {
  registerTool: vi.fn(),
  on: (...args) => {
    hooks.push(args);
  },
};
register(api);

const [name, handler] = hooks[0] as [string, PromptBuildHandler];
expect(name).toBe('before_prompt_build');
expect(await handler({ prompt: '', messages: [] }, {})).toEqual({
  appendSystemContext: expect.stringContaining('watcher_search'),
});
```
