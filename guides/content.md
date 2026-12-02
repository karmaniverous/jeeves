---
title: Markdown Content
---

# Markdown Content

From 0.13.0 a component keeps the documents an assistant reads (skills, guides, MCP server instructions, always-on rules) in `.md` files and assembles them from parts. This guide covers the rule, the layers parts live in, and the tools: `markdownPlugin`, the `.md` types, `composeMarkdown`, `renderSkill` and `platformContent`; then recipes, which define a document once and evaluate it at run time in a service or at build into a plugin's files (`fileSource`, `packageSource`, `composeContent`), and content packages.

## The rule

A document read in its own right is **content**. It lives in `.md` files and is never written in TypeScript, even when it has one part. Text that only means something next to the code that emits it (a log or error message, a script header, a test input) is not content and stays inline.

## Layers

Parts live at the layer that shares them, and each delivering package assembles its own output from the layers it needs.

| Layer | Package | Holds |
| --- | --- | --- |
| Platform | `@karmaniverous/jeeves` | Parts true for every component (`platformContent`) |
| Component | `<c>-core` | The component's common parts: always-on rules, the core of its guide |
| Delivery family | `<c>-mcp` | Parts every MCP-based delivery shares (the service's `/mcp`, a Claude plugin), and the MCP tool selection |
| Delivery | `<c>-claude`, `<c>-openclaw`, the service | Parts only that delivery uses |
| External | a content package (`@karmaniverous/jeeves-skills`, …) | Parts maintained outside any component, read through [recipes](#recipes-one-definition-two-contexts) |

Within a package, parts live in one `content/` directory at the package root, named for what they hold. `guides/` and `skills/` read directly stay where they are.

## Importing `.md` files

### Build: `markdownPlugin`

`markdownPlugin()` from `@karmaniverous/jeeves/build` (Node only) turns `import text from './part.md'` into a module whose default export is the file's text. Use the same plugin in Rollup and in Vite or Vitest:

```ts
// rollup.config.ts
import { markdownPlugin } from '@karmaniverous/jeeves/build';

export default {
  input: 'src/index.ts',
  plugins: [markdownPlugin() /* , typescript(), … */],
};
```

```ts
// vitest.config.ts
import { markdownPlugin } from '@karmaniverous/jeeves/build';
import { defineConfig } from 'vitest/config';

export default defineConfig({ plugins: [markdownPlugin()] });
```

- It acts only on ids ending in `.md` with no query: `foo.md?raw` and `foo.md?url` keep their bundler meaning.
- It reads the file from disk as UTF-8 and exports it JSON-encoded, so backticks, `${…}`, backslashes and non-ASCII text arrive exactly.
- A leading UTF-8 BOM is removed. Every other byte is kept, CRLF included (`composeMarkdown` normalizes line endings).
- Its type is structural, so neither `rollup` nor `vite` becomes a dependency of yours through it.

### Types: `@karmaniverous/jeeves/markdown`

A types-only entry point declaring `*.md` modules as `string`. Reference it once, in a file the compiler sees:

```ts
/// <reference types="@karmaniverous/jeeves/markdown" />
```

or list it in `tsconfig.json`:

```json
{ "compilerOptions": { "types": ["node", "@karmaniverous/jeeves/markdown"] } }
```

Both forms work under `moduleResolution` `Bundler` and `NodeNext`. A package that typechecks a sibling package's source through tsconfig `paths` needs the reference too, because it compiles the sibling's `.md` imports.

## Assembling content: `@karmaniverous/jeeves/content`

A browser-safe entry point (it imports no Node built-in; the build enforces it), also re-exported from the root.

### `composeMarkdown(parts)`

Joins Markdown parts into one document:

- CRLF becomes LF.
- Each part loses its leading and trailing blank lines; a part that is then empty is dropped. Nothing inside a part changes.
- Parts are joined with exactly one blank line, and the result ends with exactly one newline. With no non-empty part the result is `''`.

It doesn't interpret front matter or headings.

```ts
import {
  composeMarkdown,
  platformContent,
} from '@karmaniverous/jeeves/content';

import overview from '../content/overview.md';
import tools from '../content/tools.md';

export const instructions = composeMarkdown([
  overview,
  tools,
  platformContent.destructiveConfirmation,
]);
```

### `renderSkill({ name, description, body, frontmatter? })`

Builds a `SKILL.md` for a plugin that ships a skill assembled from layers (a Claude plugin, say).

- `name`: lower-case letters and digits in hyphen-separated words (`^[a-z0-9]+(-[a-z0-9]+)*$`), at most 64 characters. A name YAML would read as a number, boolean or null (`123`, `yes`, `null`) is written quoted.
- `description`: trimmed and each run of whitespace (any Unicode whitespace, including NBSP) collapsed to one space, then 1 to 1,024 characters. Written as a folded scalar, so `: `, `#` and quotes need no escaping. (jeeves keeps its own shipped skills' descriptions to 160 characters; that is jeeves' policy, not `renderSkill`'s.)
- `frontmatter`: any further fields the target needs (`license`, `allowed-tools`, `metadata`, or one that doesn't exist yet), so a new plugin or field needs no jeeves release. Names start with a letter and use letters, digits, `_` and `-`; `name` and `description` are reserved. A key YAML would read as a boolean or null (`on`, `Null`, `yes`) is written quoted. Values are JSON (`JsonValue`), each written on one line, which is valid YAML flow style, in the order given.
- `body` is normalized with `composeMarkdown`.

Any invalid input throws an error naming the field. The result is also read back with `validateSkillFrontmatter` (jeeves' own line reader, which checks `name` and `description`); the tests check every field through a real YAML parser under YAML 1.1 and 1.2.

```ts
import { composeMarkdown, renderSkill } from '@karmaniverous/jeeves/content';

const skill = renderSkill({
  name: 'jeeves-server',
  description: 'Browse, render and share files on a Jeeves server.',
  body: composeMarkdown([overview, tools, claudeOnly]),
  frontmatter: { license: 'BSD-3-Clause' },
});
// ---
// name: jeeves-server
// description: >-
//   Browse, render and share files on a Jeeves server.
// license: "BSD-3-Clause"
// ---
//
// …body…
```

### `platformContent`

The platform layer: parts true for every component, written for the assistant, as a frozen record of part name to Markdown (`PlatformContentName`).

| Part | What it tells the assistant |
| --- | --- |
| `destructiveConfirmation` | A destructive call without the user's confirmation is refused with a `*_CONFIRMATION_REQUIRED` error (HTTP 428), never a 2xx that did nothing. Ask the user, then repeat the call with the confirmation the tool's schema names. A preview happens only when the call sets `dryRun: true`. |

A part's **name** is API: adding one is a minor change, renaming or removing one is breaking. Its **text** is content and may be revised in any release. A component that needs fixed wording keeps its own part. Only guidance true for every component belongs here; anything a component would contradict belongs in its `<c>-core`.

The same files ship in the package under `content/platform/`, named in `package.json`:

```json
{
  "jeeves": {
    "content": {
      "destructiveConfirmation": "content/platform/destructive-confirmation.md"
    }
  }
}
```

## Recipes: one definition, two contexts

Some parts come from outside the component's own bundle: another package (a content package such as the planned `@karmaniverous/jeeves-skills`, or jeeves' own platform parts) or a file. And the same document is often delivered twice: a service serves it over `/mcp` at run time, and a plugin ships it as a `SKILL.md` file. So a document is defined once, as a **recipe**, and evaluated in the context of each delivery.

### Where each delivery gets its text

| Delivery | When its text is produced | Context |
| --- | --- | --- |
| `/mcp` instructions | at each `initialize` or `server/discover` (once per client session) | runtime |
| `/mcp` skill resource | at each resource read | runtime |
| A catalog route serving the same text (e.g. a `guide` route and its tool) | at each call | runtime |
| OpenClaw prompt context (`registerPromptContext`) | at each turn | runtime |
| OpenClaw plugin skill (`skills` in `openclaw.plugin.json`) | files in the plugin package, written at build | build |
| Claude plugin skill (`SKILL.md` in the plugin) | files in the plugin package, written at build | build |
| MCP tool descriptions | from the catalog, built once | neither: catalog text, not content parts |
| A content package used directly as skills (OpenClaw `skills.load.extraDirs`) | OpenClaw reads the files itself | outside core |

### Defining a recipe

A `ContentRecipe` is an ordered list of parts, defined once in the layer that owns the document (for an MCP guide, in `<c>-mcp`, so the service and the Claude plugin share it). A part is:

- a **string**: static text, usually a bundled `.md` import;
- **`fileSource(path, options?)`**: a file, absolute or relative to the root of the package that evaluates the recipe (the nearest folder with a `package.json` at or above `from`, so a nested one such as `dist/esm/package.json` counts; outside any package, the folder `from` is in). A relative path in a recipe shared between packages therefore names a different file in each evaluating package: for a shared recipe's own parts use bundled strings or `packageSource`, and keep `fileSource` for files the evaluating package or its operator owns;
- **`packageSource(pkg, ref, options?)`**: a part of an installed package. `ref` is a part name from the package's `jeeves.content` map, or a path inside the package (`skills/jeeves-design/SKILL.md`): a `ref` containing `/` or ending in `.md` is a path, anything else a name.

The factories and types come from the browser-safe `/content` entry point and only describe a part (frozen plain data, validated, no I/O), so a recipe can live in a browser-safe package. The package that defines a recipe depends on `@karmaniverous/jeeves` as a regular dependency, not a dev dependency: the recipe module itself calls `fileSource` and `packageSource` from `/content` when it is imported, and a Rollup config that externalises only `dependencies` would otherwise bundle jeeves into it.

```ts
// <c>-mcp/src/guide.ts
import {
  type ContentRecipe,
  packageSource,
  platformContent,
} from '@karmaniverous/jeeves/content';

import overview from '../content/overview.md';
import tools from '../content/tools.md';

export const GUIDE: ContentRecipe = [
  overview,
  tools,
  packageSource('@karmaniverous/jeeves', 'destructiveConfirmation', {
    onMissing: 'fallback',
    fallback: platformContent.destructiveConfirmation,
  }),
  packageSource(
    '@karmaniverous/jeeves-skills',
    'skills/jeeves-design/SKILL.md',
    { select: { heading: 'Specs' } },
  ),
];
```

Options, on either factory:

- **`select: { heading }`** takes one section: the heading line and everything up to the next heading of the same or a higher level. Only ATX headings (`#` to `######`) count, lines in fenced code blocks are ignored, and `heading` is compared exactly (case-sensitive) with the heading's text without its `#`s, closing `#`s and surrounding whitespace. The first match wins.
- **`onMissing`**: `'omit'` (default), `'fallback'` (with `fallback`, a static string) or `'throw'`.
- **`scope`** (`packageSource` only): `'global'` or `'local'` overrides the context's lookup for that part. An escape hatch, not the normal form.

Every part file loses a leading YAML front matter block (`---` on the first line, up to the next `---` line): front matter is never content, and a delivering package supplies its own through `renderSkill`. Each part file is capped at 256 KiB.

### Evaluating it: `composeContent(recipe, { context, from })`

`composeContent` (root, Node only) resolves every part and returns `composeMarkdown` of the results. A recipe of strings gives exactly `composeMarkdown`'s output in either context. `from` is the evaluating package's location, `import.meta.url`.

**`context: 'runtime'`** is for long-running deliveries: a service's routes and `/mcp`, OpenClaw prompt context.

- A package part is looked up under the global npm root first, then locally from `from`, so an operator's `npm install -g` of a newer content package wins over the component's pinned copy, with no component release and no restart.
- Every read re-reads the package's `package.json` and checks the part file's path, size and modification time; the text is re-read only when one changed. An updated package (new files, a new map) is picked up on the next read.
- A missing part follows its `onMissing` and never fails a request unless it says `'throw'`: `'omit'` leaves it out with one warning when it goes missing and one when it comes back; `'fallback'` uses its fallback, logged once at `info` (that's expected, not a fault).

```ts
import { composeContent, registerPromptContext } from '@karmaniverous/jeeves';

registerPromptContext(api, {
  content: () =>
    composeContent(RULES, { context: 'runtime', from: import.meta.url }),
});
```

A catalog route that serves the same document returns `composeContent(GUIDE, { context: 'runtime', from: import.meta.url })` per call, so it always agrees with every other runtime delivery of the recipe.

**`context: 'build'`** is for plugin builds and other generated files.

- A package part is looked up **only** from `from`, in the building package's own dependencies. A content package a plugin's skill draws on is a pinned `devDependency` of the plugin package, so the built file depends on the lockfile, not on the build machine's global installs.
- Nothing is cached.
- A missing part fails the build: `'omit'` and `'throw'` both throw; `'fallback'` still uses its fallback. A part that may be absent in both contexts (an operator's optional local file, say) uses `onMissing: 'fallback', fallback: ''`.

```ts
// <c>-claude/scripts/build-skill.ts
import { writeFileSync } from 'node:fs';

import { composeContent } from '@karmaniverous/jeeves';
import { renderSkill } from '@karmaniverous/jeeves/content';
import { GUIDE } from '@karmaniverous/<c>-mcp';

const body = await composeContent(GUIDE, {
  context: 'build',
  from: import.meta.url,
});
writeFileSync(
  'skills/<c>/SKILL.md',
  renderSkill({ name: '<c>', description: '…', body }),
);
```

Updates reach a plugin's users with a new plugin release.

#### Which parts count as missing

A part is missing when its package isn't installed (so a recipe can name a package before it exists), its `ref` is a name the package's map doesn't have, its file doesn't exist or is larger than 256 KiB, or its `select.heading` isn't in the file. Every path, given as `ref` or found in the map, must stay inside the package's own folder: absolute paths, `..` segments that leave it, and links that point outside it are rejected as missing parts. A rejected path and an oversized file are faults: they are logged as warnings even when the part has a fallback.

#### The global npm root

A service under NSSM or systemd may have no `npm` on its PATH, and with nvm4w the `npm` found may belong to a different Node. An operator who knows the global folder names it: the `globalRoot` option, else the `JEEVES_GLOBAL_ROOT` environment variable. A setting is then the **only** global candidate: nothing else is tried, so `npm root -g` never runs, and a package not under it is looked for locally from `from`. A setting that isn't a directory is warned about once and global lookup is skipped, with no fallback to the candidates below.

Without a setting, `composeContent` tries, in order, once per process each:

1. the running Node's own prefix: the `node_modules` folder beside `node.exe` on Windows, `<prefix>/lib/node_modules` elsewhere;
2. `npm root -g`, only when the prefix lacks the package (it can take seconds; a setting rules it out).

A package not found under one is looked for under the next, then locally from `from`. The first use of each root is logged at `info` with how it was found (`jeeves content: global root C:\nvm4w\nodejs\node_modules (Node prefix)`), so a misconfigured service is visible rather than silently serving its pinned copy. If no root resolves, global lookup is skipped with one warning and local lookup still applies. A Node upgrade moves the prefix: restart the service. Pass `logger` (anything with `info` and `warn`, such as a Fastify `app.log`) to send these messages somewhere other than the console.

#### When a client sees an update

MCP sends `instructions` only in the response that opens a client session (`initialize`; `server/discover` in the 2026-07-28 revision), and clients keep them for that session. So an updated part reaches **new sessions** (a new client, a reconnect, a restarted client) immediately, while a session already open keeps the instructions it started with. A skill resource or a route produces the current text on every **read or call**. None needs a release or restart of the delivering component. A plugin's files change only with a new plugin build.

#### Serving a recipe over `/mcp` and a route

`registerMcpEndpoint`'s `instructions` and `skill.text` take a function as well as a string (0.13.0). Give them the runtime evaluation, and give a route that serves the same document the same function, so the skill resource and the route always agree:

```ts
import { composeContent, type ContentRecipe } from '@karmaniverous/jeeves';
import { SERVER_GUIDE, SERVER_RULES } from '@acme/acme-mcp';

const evaluate = (recipe: ContentRecipe) => () =>
  composeContent(recipe, {
    context: 'runtime',
    from: import.meta.url,
    logger: app.log,
  });

await registerCatalogRoutes(app, catalog, {
  // ...
  guide: async () => ({
    status: 200,
    body: { text: await evaluate(SERVER_GUIDE)() },
  }),
});

registerMcpEndpoint(app, {
  // ...
  instructions: evaluate(SERVER_RULES),
  skill: {
    uri: 'skill://acme/SKILL.md',
    name: 'acme',
    text: evaluate(SERVER_GUIDE),
  },
});
```

- Instructions are resolved only for the request whose response carries them, so a tool call reads no package; the skill text is resolved on each read. Both are cached by `composeContent`'s freshness check.
- A function that throws (a part with `onMissing: 'throw'`, say) is logged and the request is served without it. A part left out by `'omit'` (the default) never throws at runtime.
- The plugin build evaluates the same `SERVER_GUIDE` with `context: 'build'` into its `SKILL.md`, so the three deliveries share one definition.

## Content packages

A package names its parts in its `package.json`, with the files in `files`:

```json
{
  "files": ["content"],
  "jeeves": {
    "content": {
      "overview": "content/overview.md",
      "specs": "content/specs.md"
    }
  }
}
```

Named parts are the stable interface: a consumer that addresses a part by path ties itself to the package's layout, which then becomes that package's API. A Markdown-only package with no map (`skills/<name>/SKILL.md` folders with `references/`) works too, addressed by path. Packages are located by walking `node_modules` folders, never through `exports`, so a package's `exports` needn't list its Markdown files.

jeeves is itself a content package: `@karmaniverous/jeeves` maps `destructiveConfirmation` to `content/platform/destructive-confirmation.md`. In a recipe, `packageSource('@karmaniverous/jeeves', 'destructiveConfirmation', { onMissing: 'fallback', fallback: platformContent.destructiveConfirmation })` follows a global jeeves update at runtime and uses the building package's own jeeves at build, with the bundled text as the fallback either way. A host whose global jeeves is still 0.12 has no `jeeves.content` map, so the part uses its fallback (logged at `info`) until the global jeeves is 0.13 or later.

Sources only read operator-installed packages, the evaluating package's own dependencies and files. Nothing is fetched from the network.
