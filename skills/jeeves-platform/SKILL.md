---
name: jeeves-platform
description: >
  Jeeves platform architecture: data flow, components, service discovery, managed blocks, jeeves CLI plugin install/update, platform health, service lifecycle.
---

# Jeeves Platform Skill

## Platform Architecture

Jeeves is a four-component platform coordinated by a shared library (`@karmaniverous/jeeves`):

| Component | Role | Port |
| --- | --- | --- |
| **jeeves-runner** | Execute: scheduled jobs, SQLite state, HTTP API | 1937 |
| **jeeves-watcher** | Index: file→Qdrant semantic indexing, inference rules | 1936 |
| **jeeves-server** | Present: web UI, file browser, doc render, export | 1934 |
| **jeeves-meta** | Distill: LLM synthesis, .meta/ directories, scheduling | 1938 |

Core (`@karmaniverous/jeeves`) is a **library + CLI**, not a service. No port.

## Data Flow

```
Files → Watcher (index) → Qdrant → Meta (synthesize) → .meta/ → Watcher (re-index)
                                                                      ↓
Runner (schedule) → Scripts → Services ← Server (present) ← Browser
```

## Component Interaction

- **Watcher** indexes files into Qdrant with inference rules and enrichments.
- **Meta** reads from Qdrant, synthesizes `.meta/` directories, which watcher re-indexes.
- **Runner** executes scheduled scripts that may call any service's HTTP API.
- **Server** presents files, renders documents, and provides the event gateway.
- **Core** is the `jeeves` CLI (writes the SOUL.md and AGENTS.md managed blocks, installs and updates the component plugins) plus a library the components share: service discovery, config resolution, managed-block primitives, and the plugin SDK. Core has no daemon, port or timers, and registers no tools with the gateway.

Who calls whom:

| From | To | How |
| --- | --- | --- |
| meta | watcher | HTTP: scan queries, virtual-rule registration (`/rules/register`) |
| server | watcher | HTTP: search proxy (`/api/search`) |
| server | runner | HTTP: dashboard proxy (`/runner/*`) |
| runner | gateway | LLM worker sessions |
| runner | watcher | indirectly: scripts write files, the watcher indexes them |

**Scripts' domain docs** ship with `@karmaniverous/jeeves-scripts-core` as `guides/<domain>.md` (see the `jeeves-scripts` skill), not in the scripts instance checkout.

## Endpoint Catalog

From `@karmaniverous/jeeves` 0.8.0 a component can describe its HTTP API once, as a catalog (`defineCatalog` from `@karmaniverous/jeeves/catalog`) in its `core` package. One catalog drives the service routes and their validation (`registerCatalogRoutes`, `@karmaniverous/jeeves/fastify`), the OpenAPI document (`buildOpenApiDocument`, `@karmaniverous/jeeves/openapi`, no Fastify needed), a typed client (`createCatalogClient`) and the plugin tools (`createPluginToolset` with `catalog` and `tools`). An entry's `auth` describes how it is authenticated; the component's own middleware still enforces it. A tool built from an entry is named `<component>_<entry name in snake_case>` (`runner_trigger_job`, `watcher_search`), plugin and MCP alike. Components that haven't adopted a catalog keep working unchanged. Adoption is described in the package's `guides/endpoint-catalog.md`.

**Component pattern.** What every component is built from (packages, depending on core, catalog, errors, config and redaction, auth, descriptor, content layers, plugin, service CLI, MCP, gates) is the package's [Building a Component](https://docs.karmanivero.us/jeeves/documents/Building_a_Component.html) guide. Point component authors there.

## Service Discovery

Services find each other via config resolution:

1. Component's own config file (`{configRoot}/jeeves-{name}/config.json`)
2. Core config file (`{configRoot}/jeeves-core/config.json`)
3. Default port constants

Services bind to `0.0.0.0` by default (`bindAddress` in core config). Connect to a local service via `127.0.0.1`, never `localhost`: `localhost` can resolve to IPv6 `::1` and get `ECONNREFUSED` from a service bound to IPv4.

Path roles, whatever the host:

| Role | What it holds |
| --- | --- |
| workspace | The agent workspace: SOUL.md, AGENTS.md, memory, `jeeves.config.json` |
| configRoot | Component config: `{configRoot}/jeeves-{name}/config.json`, core's in `jeeves-core/` |

## Managed Content System

`jeeves install` writes static managed blocks into workspace files using comment markers:

- **SOUL.md** — Professional discipline and behavioral foundations (block mode)
- **AGENTS.md** — Operational protocols and memory architecture (block mode)

These are the only managed blocks core writes. OpenClaw (2026.9.6+) loads only AGENTS.md, SOUL.md, IDENTITY.md, USER.md, BOOTSTRAP.md, and MEMORY.md into the prompt. TOOLS.md and HEARTBEAT.md are not loaded, so nothing written there reaches the model: put agent-facing guidance in AGENTS.md.

`jeeves install` is the only writer. Each run replaces the whole block and keeps your content outside the markers. Nothing rewrites the blocks at runtime (no plugin or service touches them), and there is no cleanup detection or escalation. `jeeves uninstall` removes both blocks (and any legacy TOOLS.md block). Core writes no skills into the workspace. Its platform skills load in place from the package via `skills.load.extraDirs` (`jeeves skills`), and each plugin ships its own skill.

## Workspace Configuration

Core reads shared defaults from `jeeves.config.json` in the workspace root:

- Precedence: CLI flags → env vars (`JEEVES_WORKSPACE`, `JEEVES_CONFIG_ROOT`, `JEEVES_GATEWAY_URL`, `JEEVES_MEMORY_BUDGET`, `JEEVES_MEMORY_WARNING_THRESHOLD`) → file → defaults
- Namespaced: `core.*` (workspace, configRoot, gatewayUrl, devRepos) and `memory.*` (budget, warningThreshold)
- Inspect with `jeeves config [jsonpath]`

**Managed instances:** the instance layout (paths, units, ports, config locations, restarts, what deploy overwrites) is in the `jeeves-platform-managed` skill, which managed instances get alongside this one.

## Recurring Checklists

Core does not write HEARTBEAT.md, and OpenClaw (2026.9.6+) never reads it. A recurring checklist for heartbeat runs lives in the heartbeat monitor's cron scratch (`openclaw cron scratch <jobId> --set "..."`); recurring work that needs its own cadence is an automation job. Check component health on demand with `jeeves status`.

## Plugin Lifecycle

The component plugins are standard OpenClaw plugins, installed and updated only through the `jeeves` CLI (`npm install -g @karmaniverous/jeeves`). There are no per-plugin installers. OpenClaw must already be installed.

```bash
# Preview: files, plugin config, exact openclaw commands (read-only)
jeeves install --config-root <root> --dry-run

# Managed blocks + runner/watcher/server/meta plugins (default: latest; pin with watcher@1.2.3)
jeeves install --config-root <root>

# Update installed Jeeves plugins (or named ones) and fill in missing plugin config; no content changes
jeeves update
jeeves update watcher@1.2.3

# Remove managed blocks and artifacts, then uninstall every Jeeves plugin
jeeves uninstall

# After any OpenClaw upgrade: re-apply the dist patches (install/update run this too)
jeeves patch-openclaw --dry-run
jeeves patch-openclaw
```

- **Install/update:** each plugin is installed with `openclaw plugins install npm:<pkg>@<ver> --pin --accept-capabilities --force`. A plugin already at that exact version is skipped (`--force-reinstall` overrides). Leftover v0.x `extensions/<id>` copies are removed.
- **Plugin config** (`plugins.entries.<id>.config`): `configRoot` is required for all four (`--config-root`, `--plugin-config <file.json>`, the existing value, then `JEEVES_CONFIG_ROOT` or `jeeves.config.json`); a missing one fails before anything changes. `apiUrl` defaults to the service's local port (`--<component>-api-url` overrides). Existing values are kept unless passed explicitly; secrets appear only as `<redacted>`.
- **Consumer config:** a plugin that declares `jeeves.consumerConfig` in its `package.json` owns a slice of its parent's config (`consumers.<plugin id>` in `{configRoot}/jeeves-<parent>/config.json`). Install and update write it (defaults, and each secret kept equal to the plugin's config field; backup, lock, atomic write) and print `<redacted>` for secrets; a mismatch fails before any change, and a value under the plugin's own section of `--plugin-config` (`{ "<plugin id>": { "<field>": "…" } }`) resolves it. `--server-plugin-key` is gone (0.13): `jeeves-server-openclaw` 3.17 declares its key this way; an older one gets a warning and no key. Uninstall leaves the slice and names it. Guide: `guides/consumer-config.md`.
- **Conversation hooks:** `hooks.allowConversationAccess` is granted only to plugins that declare conversation hooks (`jeeves.conversationHooks` in their `package.json`). Without the grant OpenClaw skips hooks such as `before_prompt_build`.
- **`--dry-run`** on install, update and uninstall prints everything it would do and changes nothing.
- **OpenClaw patches:** `jeeves patch-openclaw` re-applies Jeeves' OpenClaw dist patches (`--skip-patch` skips them in install/update). It exits non-zero when a patch site isn't found (e.g. an unsupported OpenClaw version) and must run as the user who owns the OpenClaw install.
- **Restarts.** With the gateway running, OpenClaw applies plugin changes live, and `jeeves install`/`update` say so ("applied live ...; no restart needed"). Restart the gateway only when the CLI says a change was not applied live, and after `jeeves patch-openclaw` (dist patches load at startup). The CLI never restarts anything itself. Restarting the gateway needs owner approval and must be the last action. If the CLI updated a consumer slice in jeeves-server's config, restart jeeves-server with `server_service` (action `restart`).
- Installed plugins and versions: `openclaw plugins inspect --all --json`. Service health: `jeeves status`.
- **After a Node version switch** (e.g. with a Node version manager), `jeeves skills status` shows this package's skill folders as `stale`: `skills.load.extraDirs` still points at the old Node's global `node_modules`. Reinstall the package globally under the new Node (`npm install -g @karmaniverous/jeeves`, then check `jeeves --version`), run `jeeves skills install --dry-run` and then `jeeves skills install` (it keeps the current mode and every other entry), and confirm `jeeves skills status` shows `wired`. The reinstall can bring a newer package version with changed managed blocks, so then refresh them: `jeeves install --content-only --dry-run`, then without `--dry-run` (`--content-only` skips the skills step, so it doesn't replace `skills install`).

## Installed Is Not Running; Merged Is Not Deployed

Before claiming an upgrade or a deploy:

- **Service upgrade.** Report the installed version and the running version separately. The running version is the live `/status` `version`; compare it with the installed `package.json` version, and check when the service process last started (e.g. `systemctl show <unit> -p ActiveEnterTimestamp -p MainPID -p NRestarts` on Linux). An install newer than the process start means the service never restarted.
- **App deploy.** Find the deploy target by reading the workflow YAML on the target branch and following any `uses:`, not by step names. Compare the commit running on the target with the PR's merge commit. A smoke test run before those match only proves the target is reachable and auth works.

## Memory Hygiene

MEMORY.md has a character budget (default 20,000). Core tracks:

- Character count and usage percentage
- Warning at 80% of budget (`memory.warningThreshold`)

Review is human/agent-mediated — core does not auto-delete.

`jeeves status` reports the MEMORY.md character count against the budget (OK, warning, or over budget). Core writes no memory alerts to any workspace file.

## Workspace File Size Limits

OpenClaw truncates each workspace bootstrap file (AGENTS.md, SOUL.md, IDENTITY.md, USER.md, BOOTSTRAP.md, MEMORY.md) at `agents.defaults.bootstrapMaxChars` (default 20,000 chars). Files over the limit are silently truncated. Core writes no size alerts to any workspace file, so check a file's size when you edit it.

When a bootstrap file nears the limit, trim in this order: (1) move domain-specific content to a local skill, (2) extract reference material to companion files with a pointer, (3) summarize verbose instructions, (4) remove stale content.
