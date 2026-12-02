---
title: Consumer Config
---

# Consumer Config

From 0.13.0 a plugin that consumes a Jeeves component (its **parent**) can own a slice of that component's config without a release of the parent. The plugin declares the slice in its own `package.json`; `jeeves install` and `jeeves update` write it into the parent's config file and keep its secrets in step with the plugin's own config; the parent stores the slice and acts only on the kinds of setting it has opted into. It works like a get-dotenv plugin owning a slice of its host's config.

The first consumer is `jeeves-server-openclaw` (3.17), whose key moves from the server's `keys._plugin` into its slice. In 0.13.0 the consumers are OpenClaw plugins installed by `jeeves install`; a service consuming another service is a later version's concern.

## For consumer authors

### The declaration

Add `jeeves.consumerConfig` to the plugin's `package.json`:

```json
{
  "jeeves": {
    "consumerConfig": {
      "parent": "server",
      "schema": {
        "type": "object",
        "properties": {
          "key": { "type": "string", "minLength": 1 },
          "scope": { "type": "string", "enum": ["all", "read"] }
        },
        "additionalProperties": false
      },
      "defaults": { "scope": "all" },
      "secrets": { "key": "pluginKey" }
    }
  }
}
```

- `parent`: the parent's component name. Its config is `{configRoot}/jeeves-<parent>/config.json`, and your slice is `consumers.<your OpenClaw plugin id>` in it.
- `schema`: JSON Schema for the slice, in the subset below, with `type: "object"` at the root.
- `defaults`: values written where the slice has none. A value someone set is never overwritten.
- `secrets`: slice field to the plugin-config field (`plugins.entries.<id>.config.<field>`) that holds the same seed. Two secrets can't share a plugin field, and a secret can't use a field `jeeves` writes itself (`configRoot`, `apiUrl`). Each plugin field must be declared in your `openclaw.plugin.json` `configSchema`.

The CLI reads the declaration with `npm view <pkg>@<version> jeeves.consumerConfig --json` for the exact version it installs, so it works under `--dry-run` and before the package is on disk. No declaration means nothing is read or written. A malformed declaration, or a schema the CLI can't compile, fails the command before anything changes.

### Supported schema keywords

The schema is compiled with Zod 4's `z.fromJSONSchema`, which Zod marks semi-experimental, so only this subset is accepted, at any depth:

| Keyword | Notes |
| --- | --- |
| `type` | one of `object`, `string`, `number`, `integer`, `boolean`, `array` (a single type, not a list) |
| `properties`, `required` | object fields |
| `additionalProperties` | `true` or `false` only |
| `items` | one schema for every array item |
| `enum`, `const` | allowed values |
| `minLength`, `maxLength`, `pattern` | strings; `pattern` is a JavaScript regular expression source |
| `minimum`, `maximum` | numbers, inclusive |
| `minItems`, `maxItems` | arrays |
| `default`, `description` | documentation; the declaration's `defaults` are what gets written |

Any other keyword (`format`, `$ref`, `oneOf`, …) fails the command. A type-specific keyword needs the matching `type` beside it (`minLength`, `maxLength` and `pattern` need `string`; `minimum` and `maximum` need `number` or `integer`; `items`, `minItems` and `maxItems` need `array`; `properties`, `required` and `additionalProperties` need `object`), and `minItems`/`maxItems` need `items`. `enum` and `const` stand alone: not together, no other constraint beside them, values that are strings, numbers, booleans or `null`, and of the `type` when one is given. Each `required` field must be in `properties`, and so must every `defaults` and `secrets` field when the schema lists `properties` (a schema with `additionalProperties: false` and no `properties` lists none). `default` keywords are ignored when the slice is validated (only `defaults` are written), so they can't hide a missing `required` field. Zod would otherwise drop these constraints silently, so the declaration is refused instead. Each keyword has a test in jeeves, so a Zod change fails jeeves' CI rather than your install.

### Secrets

Each secret is kept equal on both ends, the slice field and the plugin field:

| Slice field | Plugin field | Result |
| --- | --- | --- |
| set | not set | the plugin gets the slice's value |
| set | same value | nothing to write |
| set | different value | fails before any change, unless a value is passed |
| not set | set | the plugin's value is copied into the slice |
| not set | not set | a new random 256-bit hex seed is generated and written to both ends |
| a `${VAR}` reference (or not a string) | set, or passed | the plugin side is written (or kept) with a warning; the slice field is never overwritten |
| parent config missing, or a `${VAR}` reference | not set | fails before any change (a generated value could not be synced) |

A missing parent config is never created: the plugin side is written with a warning. A parent config that isn't a JSON object fails the command when a secret would have to be read or written there, unless the plugin already has its values and none is passed (then nothing changes, with a warning); a declaration without secrets only gets the warning, and nothing is written.

The installer records the secret fields in the slice's reserved `$secrets` list. A field it lists once stays listed, so it keeps being redacted. Secret values never appear in any output: the dry run, logs and errors show `<redacted>`, and they reach OpenClaw only in an owner-only batch file.

### Passing a value

To set a secret yourself (or to resolve a mismatch), pass it under your plugin's own section of `--plugin-config`, keyed by your plugin id, by plugin field:

```json
{ "jeeves-server-openclaw": { "pluginKey": "<seed>" } }
```

Keying by consumer keeps two consumers of one parent that declare the same field apart. A field your declaration doesn't name as a secret fails the command.

### What happens on install and update

1. The declaration is read and compiled; the parent config is read (read-only).
2. Defaults are filled, each secret decided, `$secrets` recorded, and the slice without `$secrets` validated against your schema. An invalid slice fails the command, naming each field, and nothing is written.
3. The slice is written first, before any `openclaw` command: under the parent file's `config.json.lock` (which serializes `jeeves` runs; a service's own config apply doesn't take it), the CLI re-reads the file and writes nothing if your slice changed since step 2; it backs the file up to `config.json.bak-<UTC timestamp>` and replaces it atomically, keeping key order, indentation, line endings and the final newline. Only `consumers.<id>` changes. A slice already in step is not written, so a re-run writes nothing.
4. The plugin is installed.
5. The installed manifest is checked: each secret's plugin field must be in `openclaw.plugin.json` `configSchema.properties`. Under `--dry-run` this is skipped, and the dry run says so.
6. The secrets are written to the plugin config.

If the install or the manifest check fails, the command fails and the slice stays; re-running is idempotent, so recovery is a re-run.

On `jeeves update`, the existing slice is validated against the **new** version's schema. If it fails, nothing is written and the command fails naming the field. Fields the new schema no longer lists are left in place with a notice and are not validated (so `additionalProperties: false` doesn't fail the update over them), and new defaults are filled. A schema with `properties` lists those; a closed schema (`additionalProperties: false`) without `properties` lists none, so every existing field is left in place with the notice; an open schema without `properties` lists everything, so every field is validated and none is reported as dropped.

`jeeves uninstall` leaves the slice and prints a notice naming the file and `consumers.<id>`.

## For parent authors

### Taking slices

Add the consumer area to your config schema once:

```ts
import { consumersSchema } from '@karmaniverous/jeeves';
import { z } from 'zod';

export const serverConfigSchema = z.object({
  port: z.number(),
  // ...
  consumers: consumersSchema.optional(),
});
```

`consumersSchema` is a record of consumer id to slice; `ConsumerConfigs` is its type. It keeps every slice field and `$secrets`. Store slices without interpreting them. Act only on kinds you have opted into: jeeves-server, for example, accepts a slice's `key` as a key. New consumers, and new fields of a kind you already act on, need no release of yours; a new kind you must act on needs one release per kind.

### Redaction

Consumer secrets are redacted wherever a `consumers` key exists: `redactConfig` and the config handlers (`createConfigQueryHandler`, `createConfigApplyHandler`) replace each field a slice's `$secrets` names with the marker, with or without their `redact` option. The apply handler also refuses a patch that writes the marker (`[REDACTED]`) back into such a field, with or without the option (400, `JEEVES_CONFIG_REDACTED_WRITE`, each path named, nothing written), so a read-edit-write round trip can't save the marker as a secret.

## Moving jeeves-server off `keys._plugin`

jeeves 0.13 removes `--server-plugin-key`, `server.pluginKey` in `--plugin-config`, and the CLI's special handling of the server's `keys._plugin`. On a host's first install of a `jeeves-server-openclaw` that declares consumer config, the slice is empty, so the plugin's existing `pluginKey` is copied into it and both ends keep the same key. The old `keys._plugin` stays in the server's config; jeeves-server 3.17 ignores or removes it.

A 0.13 CLI installing or updating an older `jeeves-server-openclaw` (before 3.17, no declaration) warns that it doesn't manage that plugin's key and writes nothing to the server's config for it. Keep such hosts on the 0.12 CLI until `jeeves` and `jeeves-server*` are aligned.
