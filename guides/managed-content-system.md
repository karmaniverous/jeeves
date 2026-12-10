---
title: Managed Content System
---

# Managed Content System

Jeeves contributes a small amount of **static** content to each OpenClaw workspace: a managed block in SOUL.md and a managed block in AGENTS.md. It writes no skills or templates into the workspace. Since 0.7.0 core ships platform skills in its package, wired by `jeeves skills` (see [Platform overview](platform-overview.md)); the spec templates (`spec.md`, `spec-to-code-guide.md`) ship with the `jeeves-specs` skill in this package's `skills/general/`. This guide covers what that content is, how it is rendered, and how it coexists with the owner's own content.

Since v1 nothing rewrites workspace files at runtime. There is no timer, no TOOLS.md, no HEARTBEAT.md, and no cross-writer convergence. See [Migrating to v1](migrating-to-v1.md). 0.7.0 adds the bootstrap-file size report to `jeeves install`; see [Migrating to 0.7](migrating-to-0.7.md).

## The Managed Block

A managed block is delimited by HTML comment markers:

```markdown
# Your Own AGENTS Content

Anything outside the markers is yours and is never touched.

<!-- BEGIN JEEVES AGENTS — DO NOT EDIT THIS SECTION | core:1.0.0 | 2026-09-25T08:39:31.418Z -->

# Jeeves Platform Agents

...platform content...

<!-- END JEEVES AGENTS -->
```

The BEGIN marker carries a version stamp (core version and render time). Marker text is unchanged from v0.x, so re-rendering an instance that was managed by v0.x replaces the old block in place, including any v0.x cleanup flag inside it.

```typescript
interface ManagedMarkers {
  begin: string;
  end: string;
  title?: string; // H1 inside the block
  position?: 'top' | 'bottom'; // where a NEW block is inserted (default 'top')
}
```

Marker sets: `SOUL_MARKERS`, `AGENTS_MARKERS` (both `position: 'bottom'`), and `LEGACY_TOOLS_MARKERS` (only for stripping v0.x TOOLS.md blocks).

## Content Lives in the CLI

The content bodies are private to the `jeeves` CLI. Markdown sources live in `content/` and are inlined into the CLI bundle at build time (since 0.13.0 the package no longer ships them as files). The library does not export them (its exported `platformContent` parts are a different thing: see [Markdown Content](content.md)), and nothing but `jeeves install` renders them. That keeps one writer for platform content (spec v1 §2.2, decision log #5).

`jeeves install` renders:

| Output | Destination |
| --- | --- |
| SOUL managed block | `{workspace}/SOUL.md` (inserted or replaced in place) |
| AGENTS managed block | `{workspace}/AGENTS.md` (inserted or replaced in place) |
| Core config (only if missing) | `{configRoot}/jeeves-core/config.json` |

- Replacing an existing block keeps content before and after it where it was.
- Inserting a new block uses the marker set's `position`; an orphaned BEGIN marker (BEGIN without END) is stripped first.
- For a fixed version the output is deterministic apart from the render time in the stamp.
- `jeeves install --dry-run` lists what it would write (each managed block and the core config if it is new) and writes nothing.
- `jeeves uninstall` removes the blocks (plus any legacy TOOLS.md block) and the core `config.schema.json`. It leaves the core `config.json` in place. Nothing writes TOOLS.md any more.
- Neither `jeeves install` nor `jeeves uninstall` touches `{workspace}/skills/` or `{configRoot}/jeeves-core/templates/`: skill folders and templates written by v0.x are never deleted. Since 0.7.0 the platform skills load from the package via `skills.load.extraDirs` (`jeeves skills`), not from the workspace.
- After writing, `jeeves install` reports each bootstrap file's size against OpenClaw's truncation limits, split into the Jeeves block and the owner's content; `--strict` exits non-zero at 90% of a limit.

The generic, pure transforms stay in the library for any marker set: `renderManagedBlock`, `upsertManagedBlock`, `removeManagedBlock`, `parseManaged`, `formatBeginMarker`, `formatEndMarker`.

## Budgets

OpenClaw truncates each bootstrap file at `agents.defaults.bootstrapMaxChars` (default 20,000 chars). The limit covers the whole file, so every char Jeeves uses is a char the owner can't.

| Budget (internal to the CLI) | Chars  |
| ---------------------------- | ------ |
| SOUL block                   | 7,500  |
| AGENTS block                 | 7,500  |
| Both blocks together         | 15,000 |

Each budget measures the full rendered block (markers, stamp, and title included) and is at most half the per-file limit. `src/cli/jeeves/content/platformSections.test.ts` fails the build if content outgrows them. To add content, trim elsewhere or move it out of the bootstrap files (for example into a plugin skill).

## Where Other Content Goes

| Content | Home |
| --- | --- |
| Platform identity and protocols | SOUL/AGENTS managed blocks (this package) |
| Platform how-to and reference | Core's platform skills (`skills/general/`, `skills/openclaw/`, `skills/self-hosted/`), loaded via `jeeves skills` |
| Component rules that must always be in context | The component plugin's `before_prompt_build` hook (`registerPromptContext`) |
| Component how-to | The component plugin's own skill (manifest `skills`) |
| Live state (counts, health, versions) | The component's `*_status` tool |

## File Helpers

- **`atomicWrite(filePath, content, { mode? })`**: temp file + rename, retrying EPERM on Windows. With `mode`, the temp file gets exactly that mode before the rename.
- **`withFileLock(filePath, fn, staleMs?)`**: cross-process advisory lock by atomic `mkdir` of `{file}.lock` (the same convention proper-lockfile used, so mixed-version holders exclude each other). Fails fast with `code: 'ELOCKED'`; takes over locks older than `STALE_LOCK_MS` (2 minutes), serialising takeovers through a `{file}.lock.takeover` guard so a lock another process just re-took is never deleted. Registers no signal handlers and starts no timers, so the lock is not refreshed while held: `fn` must finish well within the stale threshold (it is meant for a short read-modify-write).
