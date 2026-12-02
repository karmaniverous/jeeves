---
title: Migrating to 0.13.0
---

# Migrating to 0.13.0

0.13.0 makes core the place a component gets its **content** and its **consumers' config** from, and closes gaps the jeeves-server MCP work exposed. For jeeves-meta, jeeves-runner, jeeves-watcher and jeeves-scripts-core every change is additive: 0.13.0 installs into them as they are, and before release it is proven to pass their gates on its packed tarball (Decision 100). Two changes are not additive, and both reach only jeeves-server, which adopts 0.13.0 in 3.17: the `/mcp` endpoint forwards fewer credential headers by default, and the installer's jeeves-server key handling is replaced by consumer config.

- [For every component](#for-every-component): the version range, and what you can adopt.
- [For jeeves-server](#for-jeeves-server): the two non-additive changes, and the rest of 3.17's adoption.
- [For hosts](#for-hosts): which CLI to run until `jeeves` and `jeeves-server*` are aligned.

## For every component

### Depend on `^0.13.0`

Depend on core with the same caret range in every package: `^0.13.0` admits 0.13 patches and nothing else while core is 0.x. Components that pin an exact version (watcher, meta and runner pin 0.11), and the packaging tests that assert the exact pin in meta and runner, move to the caret range when they next update core ([jeeves-watcher#322](https://github.com/karmaniverous/jeeves-watcher/issues/322), [jeeves-meta#256](https://github.com/karmaniverous/jeeves-meta/issues/256), [jeeves-runner#145](https://github.com/karmaniverous/jeeves-runner/issues/145)).

### Nothing to change; this is what you can adopt

| What | Where | Guide |
| --- | --- | --- |
| Content as `.md` parts: `markdownPlugin` for Rollup and Vitest | `@karmaniverous/jeeves/build` | [Markdown Content](content.md) |
| `.md` import types | `@karmaniverous/jeeves/markdown` (types only) | [Markdown Content](content.md) |
| `composeMarkdown`, `renderSkill`, `platformContent`, recipe parts (`fileSource`, `packageSource`) | `@karmaniverous/jeeves/content` (browser-safe; also from the root) | [Markdown Content](content.md) |
| `composeContent`: one recipe evaluated at runtime or at build | root (Node only) | [Markdown Content](content.md) |
| `redactConfig`, `REDACTED`, and a `redact` option on the config handlers | root | [Endpoint catalog: routes](endpoint-catalog.md) |
| `createServiceCli(descriptor, { catalog })`: standard commands send credentials | root | [The service CLI](endpoint-catalog.md#the-service-cli) |
| `consumersSchema`: let plugins own a slice of your config | root | [Consumer Config](consumer-config.md) |
| The component pattern, end to end | — | [Building a Component Plugin](building-a-component-plugin.md) |

Three of these behave in ways worth knowing before you adopt them.

**`redactConfig` returns the config as JSON sees it.** It copies an object by a JSON round trip, so what is serialised can't bypass redaction: a `Date` field comes back as its ISO string, a class instance as a plain object, `toJSON` and boxed primitives behave as in `JSON.stringify`, and a cycle or a `BigInt` throws. The config handlers apply it to their response only when there is something to redact (the `redact` option, or a consumer slice's `$secrets`); without either they return your config object itself, exactly as in 0.12.

**`createServiceCli` with `catalog` prints the parsed response.** `status`, `config` and `config apply` print the entry's schema-parsed response, not the raw body. `standardEntries`' `status` schema drops top-level keys other than `name`, `version`, `uptime`, `status` and `health`, so if your `/status` returns fields of its own at the top level, move them into `health` or they disappear from the output. `health` keeps every field by default; a `healthSchema` you pass must be loose (`z.looseObject`) or name every field, because a plain `z.object` drops the ones it doesn't name. Without `catalog` nothing changes. A component that replaced the `config` commands to send a credential (jeeves-watcher, jeeves-server) can drop the replacement once it passes `catalog`. Dropping it changes the component's CLI for its users: the flag becomes `--api-key` and the variable `JEEVES_<NAME>_API_KEY`, and anything else the replacement did (another key source such as a config file, a hint after a 401 or 403, its own error text) is gone. Keep a replacement whose CLI is part of your contract, or note the change in your release.

**Consumer secrets are always redacted.** Wherever a config has a `consumers` key, each field a slice lists in `$secrets` is redacted by `redactConfig` and both config handlers, and an apply that writes the marker back at one is refused (400 `JEEVES_CONFIG_REDACTED_WRITE`), with or without the `redact` option. No released component has a `consumers` key, so nothing changes until you add one.

### Content files no longer shipped

The package no longer ships `content/agents-section.md` or `content/soul-section.md`: the CLI inlines them, and `exports` never exposed them. Nothing in the released components reads them from disk. `content/platform/` ships instead, with a `jeeves.content` map, so a recipe can read `destructiveConfirmation` from an installed jeeves.

## For jeeves-server

### `/mcp` forwards only the selected tools' credential headers

0.12's `registerMcpEndpoint` forwarded every credential header the catalog declared. 0.13 forwards only those the **selected tools'** entries declare: `authorization` for a `bearer` scheme, the lower-cased name of a `header` scheme. jeeves-server's `X-API-Key`, declared only on the key-exchange routes, which are not tools, is no longer forwarded, and no option is needed for that.

To narrow further, pass `credentialHeaders` (lower-case names, each declared by a selected tool; `[]` forwards nothing). A name no selected tool declares, a non-lower-case name or `cookie` throws at registration. Check that each tool still authenticates: a tool call to a protected entry, with and without the key.

### The installer's key handling is now consumer config

The 0.13 CLI removes `--server-plugin-key`, `server.pluginKey` in `--plugin-config`, and its special handling of the server's `keys._plugin`. In their place `jeeves-server-openclaw` declares its key as **consumer config** in its `package.json`, and `jeeves install`/`update` keep the plugin's `pluginKey` equal to `consumers.jeeves-server-openclaw.key` in the server's config. A declaration of that shape (jeeves-server settles its own in [jeeves-server#339](https://github.com/karmaniverous/jeeves-server/issues/339)):

```json
{
  "jeeves": {
    "consumerConfig": {
      "parent": "server",
      "schema": {
        "type": "object",
        "properties": { "key": { "type": "string", "minLength": 1 } }
      },
      "secrets": { "key": "pluginKey" }
    }
  }
}
```

- **The server** adds `consumers: consumersSchema.optional()` to its config schema and accepts a slice's `key` as a key. It ignores or removes the old `keys._plugin` ([jeeves-server#339](https://github.com/karmaniverous/jeeves-server/issues/339)).
- **The plugin** declares `pluginKey` in its `openclaw.plugin.json` `configSchema` (checked after OpenClaw installs the plugin), and **registers without `pluginKey`**: the installer writes the secret into plugin config only after `openclaw plugins install` and that check, so with a running gateway the plugin first activates without its key, then OpenClaw hot-reloads it when the key lands. Registration must not fail or crash-loop, and the reloaded plugin must use the key. Cover it with a test.
- **Moving a host over.** On a host's first 0.13 install of a declaring plugin, the slice is empty, so the plugin's existing `pluginKey` is copied into it and both ends keep the same key. A value for the key is passed under the plugin's own section of `--plugin-config` (`{ "jeeves-server-openclaw": { "pluginKey": "…" } }`).
- **An older plugin.** A 0.13 CLI installing or updating a `jeeves-server-openclaw` with no declaration (before 3.17) warns that it doesn't manage that plugin's key and writes nothing to the server's config for it.

See [Consumer Config](consumer-config.md) for the declaration, the schema keywords core accepts and the secret rules.

### The rest of 3.17's adoption

None of these is required by 0.13.0; each replaces code jeeves-server maintains today.

- **Redaction.** Replace the hand-listed keys in `routes/config.ts` and `redactApplyResult` with `redact: { paths }` on `createConfigQueryHandler` and `createConfigApplyHandler`. The query is redacted before `?path=` is applied, and an apply that writes the marker back is refused.
- **Content as `.md` parts.** Move the MCP guide out of TypeScript into `.md` parts at their layers (`jeeves-server-core`, `jeeves-server-mcp`, the service), bundled with `markdownPlugin` and typed through `@karmaniverous/jeeves/markdown`. Define the guide once as a recipe in `jeeves-server-mcp`.
- **Dynamic `/mcp` content.** `instructions` and `skill.text` accept a function. Pass `() => composeContent(GUIDE, { context: 'runtime', from: import.meta.url })`: instructions are resolved on each `initialize`, the skill on each read, so an updated content package or part file reaches the next session without a restart. Serve the same recipe from the `guide` route, and build `jeeves-server-claude`'s `SKILL.md` from it with `renderSkill` in the `build` context.
- **The service CLI.** `createServiceCli(descriptor, { catalog })` replaces `apiCommands.ts`; the commands take `--api-key`, falling back to `JEEVES_SERVER_API_KEY`. That renames today's `--key` and `JEEVES_SERVER_KEY` and drops `-c` (a key read from the config file) and the hint after a 401 or 403: a user-visible change for 3.17's release notes and docs.

## For hosts

Keep a host on the 0.12 `jeeves` CLI until `jeeves` and the `jeeves-server*` packages are aligned (jeeves-server 3.17). A 0.13 CLI installing a pre-3.17 server plugin manages no key for it, and a 0.12 CLI doesn't know consumer config.
