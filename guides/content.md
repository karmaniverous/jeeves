---
title: Markdown Content
---

# Markdown Content

From 0.13.0 a component keeps the documents an assistant reads (skills, guides, MCP server instructions, always-on rules) in `.md` files and assembles them from parts. This guide covers the rule, the layers parts live in, and the tools: `markdownPlugin`, the `.md` types, `composeMarkdown`, `renderSkill` and `platformContent`.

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
