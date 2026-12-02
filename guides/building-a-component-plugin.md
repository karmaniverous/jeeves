---
title: Building a Component Plugin
---

# Building a Component Plugin

This guide walks through building a Jeeves component plugin: a standard OpenClaw plugin that uses `@karmaniverous/jeeves` for settings resolution, tools, always-in-context rules, and lifecycle hygiene.

Plugins do **not** write workspace files. Static platform content (the SOUL/AGENTS managed blocks) is rendered only by `jeeves install`; live state is served by your plugin's tools. Upgrading a v0.x plugin? See [Migrating to v1](migrating-to-v1.md). For what changed in 0.7.0 (including the `fetchJson`/`postJson` timeout), see [Migrating to 0.7](migrating-to-0.7.md).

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
- `tools`: catalog entries to expose as tools (`true`, or `{ description?, inputAliases?, catalogMode? }`), in catalog order. Requires `catalog`.
- `auth`: the credential (`{ bearer }`, `{ header }`, `{ query }` or `{ cookie }`, each value a string or a lazy resolver), attached only to entries whose `auth` lists that kind. Without a `catalog` nothing is sent, as in 0.7.0.
- `api`: appends the descriptor's `customPluginTools(api)`. Duplicate tool names throw.

See [Adopting the Endpoint Catalog](endpoint-catalog.md).

The `{name}_service` tool uses `createServiceManager`. On Linux it manages an existing system unit in place: `install` is a no-op that reports the unit, and start/stop/restart run plain `systemctl`, authorized by the polkit rule jeeves-tools installs (no sudo; the gateway runs with `NoNewPrivileges`). `status` names the unit and scope it read. Without a system unit it uses a user unit and first checks for a user bus. The README's Service Management section has the details.

### Plugin config

Read settings from `plugins.entries.<id>.config` with `resolvePluginSetting` / `resolveOptionalPluginSetting`. `jeeves install` writes them. It writes only the keys in its registry (`src/cli/jeeves/plugins/pluginConfigSchema.ts`), because every Jeeves manifest `configSchema` sets `additionalProperties: false`. When you add a key, ship it in the manifest and add it to that registry in the same release: say whether it is required, give its default, name its CLI option, and mark it secret if it is one. `configRoot` is shared by every plugin and comes from `--config-root`.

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

Keep the rules text in your `core` package and put it on the descriptor as `promptRules` (and your skill's contents as `skill`), so the plugin and the service both reach them. Core registers neither: the plugin passes `promptRules` to `registerPromptContext`, and its build writes `skill` as `SKILL.md` into the folder `openclaw.plugin.json` lists under `skills`.

Rules the agent must see on every turn (e.g. "search before grepping") are injected with OpenClaw's `before_prompt_build` hook, returning `{ appendSystemContext }`:

```typescript
import { registerPromptContext, type PluginApi } from '@karmaniverous/jeeves';

const RULES = `## Watcher
- Run watcher_search FIRST when finding files in indexed paths.`;

export default function register(api: PluginApi): void {
  registerPromptContext(api, { content: RULES, priority: 10 });
  registerTools(api);
}
```

- Keep rules short and static. Put detail in your skill; put live numbers behind a tool.
- For dynamic text, pass a provider (`content: () => string | Promise<string>`). It is awaited on every prompt build (bounded by `timeoutMs`), so keep it fast: serve a value your plugin already holds rather than calling the network each time.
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

## Step 9: Ship Your Skill

Skills ship inside the plugin package and are declared in the manifest (`openclaw.plugin.json`: `"skills": ["skills"]`). Every `SKILL.md` needs `name` and `description` frontmatter or OpenClaw skips it; enforce that in a test:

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
