---
name: jeeves-platform
description: >
  Jeeves platform architecture: the four components, data flow, who calls whom, endpoint catalogs, and checking that an upgrade or deploy really took effect.
---

# Jeeves Platform Skill

What Jeeves is made of and how the parts fit. Running the `jeeves` CLI on an OpenClaw host (plugins, managed blocks, skills wiring, service discovery) is the `jeeves-cli` skill.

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

**Scripts' domain docs** ship with `@karmaniverous/jeeves-scripts-core` as `guides/<domain>.md` (on a Jeeves instance, the `jeeves-scripts` skill), not in the scripts instance checkout.

## Endpoint Catalog

From `@karmaniverous/jeeves` 0.8.0 a component can describe its HTTP API once, as a catalog (`defineCatalog` from `@karmaniverous/jeeves/catalog`) in its `core` package. One catalog drives the service routes and their validation (`registerCatalogRoutes`, `@karmaniverous/jeeves/fastify`), the OpenAPI document (`buildOpenApiDocument`, `@karmaniverous/jeeves/openapi`, no Fastify needed), a typed client (`createCatalogClient`) and the plugin tools (`createPluginToolset` with `catalog` and `tools`). An entry's `auth` describes how it is authenticated; the component's own middleware still enforces it. A tool built from an entry is named `<component>_<entry name in snake_case>` (`runner_trigger_job`, `watcher_search`), plugin and MCP alike. Components that haven't adopted a catalog keep working unchanged. Adoption is described in the package's `guides/endpoint-catalog.md`.

**Component pattern.** What every component is built from (packages, depending on core, catalog, errors, config and redaction, auth, descriptor, content layers, plugin, service CLI, MCP, gates) is the package's [Building a Component](https://docs.karmanivero.us/jeeves/documents/Building_a_Component.html) guide. Point component authors there.

## Installed Is Not Running; Merged Is Not Deployed

Before claiming an upgrade or a deploy:

- **Service upgrade.** Report the installed version and the running version separately. The running version is the live `/status` `version`; compare it with the installed `package.json` version, and check when the service process last started (e.g. `systemctl show <unit> -p ActiveEnterTimestamp -p MainPID -p NRestarts` on Linux). An install newer than the process start means the service never restarted.
- **App deploy.** Find the deploy target by reading the workflow YAML on the target branch and following any `uses:`, not by step names. Compare the commit running on the target with the PR's merge commit. A smoke test run before those match only proves the target is reachable and auth works.
