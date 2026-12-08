---
title: Migrating to 0.15.0
---

# Migrating to 0.15.0

0.15.0 lets a component build all its plugin tools from its catalog: plugin tools take the same per-tool settings as `/mcp` tools, including a timeout, and a caller may omit fields that have defaults. Both changes are additive: there is nothing to migrate, and every released component installs 0.15.0 as it is (before release it is proven to pass their gates on its packed tarball, Decision 73). jeeves-runner is the first to use them, to name its tools from its catalog (jeeves-runner#134).

## Depend on `^0.15.0`

Move every package to the same caret range when you want any of this. `^0.15.0` admits 0.15 patches and nothing else while core is 0.x.

## What you can adopt

| What | Where | Guide |
| --- | --- | --- |
| `timeoutMs`, `defaults` and `fixed` on a plugin tool, as on an `/mcp` tool | `createPluginToolset` `tools` settings | [Tool settings](endpoint-catalog.md#tool-settings) |
| The shared settings schema and preset merge, for tools you build yourself | `catalogToolSettingsSchema`, `CatalogToolSettings`, `CatalogToolPresets` (the `defaults` and `fixed` part, also on `CatalogToolOptions`), `applyToolPresets` (`@karmaniverous/jeeves/catalog`) | [Tool settings](endpoint-catalog.md#tool-settings) |

`McpToolSettings` and `CatalogToolSelection` keep their names; they are now the shared settings (plus `description` and `catalogMode` for plugin tools).

## What changes without you doing anything

**Defaulted fields are optional tool parameters.** A field with a Zod `.default()` is no longer listed as required in a tool's schema, at any depth up to a plain union, intersection, tuple, lazy schema, pipe or codec, and a call that omits it no longer fails: the tool leaves it off the request and your route applies the default. Plugin tools and `/mcp` tools change alike. Schemas only loosen, so a tool-surface snapshot changes only if one of your tools has a defaulted field. See [Defaulted fields](endpoint-catalog.md#defaulted-fields).

**`defaults` keys are checked.** A `defaults` key that names no tool parameter now throws when the tools are built, as a `fixed` key always did. Before, it was silently ignored.

**`/mcp` validates its tool settings.** `registerMcpEndpoint`, `prepareCatalogMcpServer` and `createCatalogMcpServer` throw for settings the shared schema refuses, such as a `timeoutMs` that isn't a positive integer.

## Tool names

Every tool built from a catalog entry, plugin or MCP, is named `<component>_<entry name in snake_case>`, with no override; a tool you build yourself follows the same `<component>_<action>` form. To keep an old name for a release, register a copy of the tool under it yourself; core has no alias option.
