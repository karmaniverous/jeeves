---
name: jeeves-coding
description: >
  Engineering standards for writing code: coding rules, schema-first Zod, testing, dependencies, GitHub identity, pre-PR checklist, briefing coding sub-agents.
---

# Engineering Standards

These standards apply to ALL code work — whether done directly or via sub-agents. When spawning sub-agents for coding tasks, include the relevant rules in the task prompt. Sub-agents don't inherit your context — if you don't pass the rules, they don't exist.

**Deciding what to build** (specs, design and architecture decisions, the development process) is covered by the `jeeves-specs` skill. Its implementation stages (Stages 3–4) and its quality and release gates are carried out under this skill's standards.

---

## Core Coding Rules

Design-first principles (converge on the design before coding, services-first architecture, open-source first) are in `jeeves-specs`.

1. **Schema-first** — Runtime schema (Zod) is source of truth; TypeScript types derived via `z.infer<>`; validation centralized. Plain TypeScript `interface` declarations for config surfaces are not acceptable.
2. **300 LOC hard limit** — If a file would exceed 300 lines, stop and decompose first. No exceptions.
3. **Avoid `any`** — Prefer `unknown` + narrowing; if unavoidable, narrowest scope + rationale.
4. **Adequate tests** — Prefer a rule, a type or a schema to a test, and write only the tests the change needs (see Testing). A module needs no test file of its own.

## Module Design

- **Single Responsibility** applies to modules as well as functions.
- Prefer many small modules over a few large ones.
- Keep module boundaries explicit and cohesive; avoid "kitchen-sink" files.
- Co-locate tests with modules for discoverability.

## Config Surfaces

- Define config with **Zod schemas** — never bare TypeScript interfaces.
- Derive types: `type MyConfig = z.infer<typeof myConfigSchema>`
- Generate **JSON Schema** from Zod for IDE DX (`$schema` pointer in config files).
- Validate at load time — fail fast with clear error messages.
- `init` commands generate config with `$schema` pointer already in place.

## Content

**Test:** is this a document someone reads in its own right (a skill, a guide, MCP server instructions, always-on rules)? Then it is content: it lives in `.md` files and is never written in TypeScript, even when it has one part. Text that only means something next to the code that emits it (a log or error message, a script header, a test input) is not content and stays inline.

- **Parts live at the layer that shares them.** Platform-wide parts come from `@karmaniverous/jeeves` (`platformContent`). A component's common parts (always-on rules, the core of its guide) live in `<c>-core`. Parts every MCP-based delivery shares live in `<c>-mcp`. Parts only one delivery uses (`<c>-claude`, `<c>-openclaw`, the service) live in that package. One `content/` directory per package, files named for what they hold.
- **Each delivering package assembles its own output** from the layers it needs: `composeMarkdown(parts)` joins parts, `renderSkill({ name, description, body, frontmatter? })` builds a `SKILL.md` (both from `@karmaniverous/jeeves/content`, browser-safe).
- **A document delivered more than once is one recipe** (`ContentRecipe` of strings, `fileSource` and `packageSource` parts, from `/content`), defined in the layer that owns it and evaluated with `composeContent` (root, Node only): `context: 'runtime'` in a service or prompt context (global installs first, read fresh, a missing part left out), `context: 'build'` in a plugin build (the plugin's own pinned dependencies, a missing part fails the build). Never define the same document twice.
- **Import `.md` as strings** with `markdownPlugin()` from `@karmaniverous/jeeves/build` in the Rollup and Vitest configs, and type them with `/// <reference types="@karmaniverous/jeeves/markdown" />` (or `compilerOptions.types`).
- The [Markdown Content](https://docs.karmanivero.us/jeeves/documents/Markdown_Content.html) guide walks through the setup.

## Jeeves Components

Building or changing a Jeeves platform component (a `<c>-core`, service, SDK, OpenClaw plugin, `-mcp` or `-claude` package)? Follow the component pattern in the [Building a Component](https://docs.karmanivero.us/jeeves/documents/Building_a_Component.html) guide from `@karmaniverous/jeeves`: packages, depending on core, catalog, errors, config and redaction, auth, descriptor, content layers, plugin, service CLI, MCP and gates.

## Testing

- **Unit tests** for pure services (no fs/process/network), **integration tests** for adapters/seams (minimal end-to-end slices).
- Put similar cases in one table-driven test, one row per case that could break on its own.

### Adequate coverage

**Coverage is adequate when the repo's automated checks together catch the bugs we would really mind, with a test only where no other check can.** It is the least we need, not full coverage. Every test has to be run, read and changed for as long as it exists. Before writing or keeping one, ask in this order:

1. **Would another automated check catch the bug?** The compiler, lint, the build: a bug one of them catches does NOT belong in a test. Nor does one that a library or another test guards.
2. **What bug would the test catch?** If you can't say it in one concrete sentence, write no test.
3. **Would we mind?** Lost data, leaked access, wrong money, broken upgrades and silent failures: yes. A wrong label, or anything we would find quickly and fix cheaply: no. When it is unclear, ask a human. Until the answer comes, write one only for access, secrets, deleting data and changes to live systems.

A test earns its place when nothing else catches the bug, you can name it, and we would mind it. Name the bug and the harm for each new test, or group of cases for one bug, where the repo's instructions say, or else in the PR.

- **Turn a category of tests into a rule.** When a kind of test keeps coming up, ask what would replace them all: a lint rule, a stricter type, a schema, or one source with any copy generated from it. A new lint rule, check or category of harm needs a human's approval first. For that and for unclear harms, see [extending the tooling](references/extending-the-tooling.md).
- **No coverage gates.** A percentage says which code ran, not whether a bug we would mind would be caught. Don't add one; propose removing any you find (see there).
- **One test per behaviour**, at the level where it matters, not per module or layer.
- **Look for tests to delete** in the files you touch. Removing many tests is worth letting a bug through now and then; removing one test is not worth a bug we would mind.

### No trivial tests

**Ask of every test, and of every assertion in it: does this make someone maintain the same content in two places, even part of it?** Then, unless excepted below, it is trivial, such as a test that a phrase is in a guide, or gone from it: don't write it, and remove it from the files you touch. Before removing one, list the values it happens to check, such as a name filled into a text, and check any that earns a test by itself. Keep one source instead, in this order:

1. **Drop the second copy** and point to the source. A guide names `--help`, not each command.
2. **If the copy has to exist, generate it.** A script writes it from the source, and nobody edits it by hand. One automated check runs the script and fails when the result differs from the committed copy.

Never keep two hand-written copies with a test between them (a guide's command table and the CLI).

Content is what someone wrote down, not what code works out: the wording of a skill, guide, template, message or description, and declared constants, defaults, lists and settings.

- **Failing when the content changes is not a reason to keep a test.** The diff already shows the edit. The bug has to be code doing the wrong thing.
- **A safety rule in a prompt or skill is content too.** A test that its sentence is there doesn't show that anything obeys it. Test the code that enforces the rule.
- **"No test: text only" is a complete answer** for a change to content or declarations, except a declaration that decides access, secrets, deleting data or changing live systems (a policy, an auth default, redacted keys). Test what it does, such as a request with no key being refused. If only its value can be checked, check the one entry that matters.
- **A rule over every file is not a copy.** Links resolve, no private path, a size limit: it repeats none of the text. Propose it as a lint rule or other check, or make it a test if it earns one. Comparing a document with the code is still two copies.

| Trivial | Not trivial: now ask the three questions |
| --- | --- |
| The rendered checklist contains a sentence of its template | A value passed in reaches the output, and the branch for a missing one works. |
| The default is 30; the list has these 12 names | What the code does at the limit, or with the setting left out |

A copied literal is otherwise right only for a format that released versions or other systems read or wrote, such as signed links, where a change breaks them. Name them in the test. People or Claude reading a text don't count.

## Quality Gate Tooling

Run the repo's lint, typecheck, test, and build commands before each commit. All quality gates must pass before you commit.

- **Push after every commit.** Don't accumulate unpushed local commits. The owner needs to be able to see your work at any time.
- All quality gates must pass before claiming work is complete.

## Shared CI Workflows

When designing or changing CI workflows or actions that many repos call (reusable workflows, composite actions): **CI provides the framework; each repo provides the scripts.**

- Never give a job a default command, `npm run <script> --if-present`, or a "run script X if it's defined" hook. Each fails silently when a repo lacks the script, and the job goes green having checked nothing.
- Every command a job runs comes from a caller input (for example a JSON list of commands). Each job's input is required, with `[]` meaning "nothing to run".
- Validate the caller against the repo's layout before installing anything (for example, a service directory with no service inputs, or service inputs with no service directory), and fail with an error that names the input.
- Defaults are fine only for settings that aren't scripts: paths, branch lists, limits.
- Callers then differ from repo to repo: same shape, their own commands. That is the point, not duplication to remove.

## Cross-Package Verification

When changes affect exports consumed by another repo:

- Standalone scripts passing ≠ "ready for review."
- Use `npm link` or equivalent to verify the consumer builds against your changes.
- Only claim completion when BOTH repos pass.

## Dependencies: Latest Versions Required (HARD GATE)

**NEVER use a superseded version of ANY dependency without direct human authorization.** When adding a new dependency — or creating a new project — ALWAYS check the latest stable version and use it. This applies to runtime deps, dev deps, and peer deps alike.

- Before `npm install <package>`: run `npm view <package> version` (or check npmjs.com) to confirm you're installing the current major.
- Before spawning sub-agents that install packages: include the latest version in the task prompt, or instruct the sub-agent to verify latest before installing.
- If the latest major has known breaking issues that block adoption, flag it to the human — don't silently pin an old major.

LLMs are trained on stale data. Your training cutoff means you will default to old versions of everything. **Assume your version knowledge is wrong** and verify before every install.

_Earned: 2026-05-12, created the jeeves-tools repo with Zod 3 despite Zod 4 being available since mid-2025. Shipped 84 commits on the old major before catching it._

## Dependencies: Local Over Global

- **Dev dependencies belong in the project, not the global environment.** Install with `npm install --save-dev`, not `npm install -g`.
- This guarantees reproducibility across machines and CI. Global installs mask environment differences that cause "works on my machine" failures.
- **Rare exceptions:** Tools that are genuinely machine-level utilities. If in doubt, install locally.

## Dependency Failures

When a third-party dependency is broken:

1. Summarize the failure concisely.
2. Enumerate options: switch dependency → fix upstream → temporary pin → shim (last resort).
3. Recommend with rationale.
4. Do NOT immediately code around the problem.

The steps above are for a dependency that is broken. When an update works but changed behaviour on purpose, so tests that relied on the old behaviour fail, adapt the tests instead. **Tests broken by a dependency update** (find which update caused each failure, install missing test browsers, known jsdom 31 and lucide-react breaks): follow [references/dependency-bump-test-breaks.md](references/dependency-bump-test-breaks.md).

## CHANGELOG

- **Do not manually update CHANGELOG.md** — it is generated as part of the release process (e.g. via `standard-version`, `changesets`, or equivalent). Conventional commit messages are the input; the tooling produces the output.

## Dev Workspace

- **Clone location:** the directory where the owner keeps dev repos, as `<dev repos>/{org-or-userid}/{repo}`. If you don't know where that is, ask before cloning. Do not clone repos elsewhere.
- Fresh clones are preferred over copying existing checkouts — `npm install` from registry is faster than disk-copying `node_modules`.
- Dev directory is NOT indexed by jeeves-watcher. Dev work stays off the archive.

## Editing Files Safely

- **Windows: never round-trip source through PowerShell `Get-Content`/`Set-Content`.** It re-encodes UTF-8, so non-ASCII characters such as `§` come back as mojibake (`Â§`). Use your edit tool or Node `fs`. Before committing a bulk rewrite, grep the diff for `Â` and `â€`.
- **Masked `${{ }}` expressions.** Tool output masking can turn GitHub Actions expressions such as `${{ github.token }}` into three asterisks, which then get written into the file. After writing any workflow or other YAML file: grep it for three asterisks (expect none) and check it parses (`python3 -c "import yaml;yaml.safe_load(open('<file>'))"`). If it is damaged, rebuild the line with a script that writes `$` as `chr(36)`.

## GitHub Identity

- **Act only as the GitHub identity your environment gives you,** and never switch accounts yourself. On a Jeeves instance, the `jeeves-github` skill says which account acts and how to use its token.
- **Never print, echo or log a token.** A credential step that fails (unreadable file, empty token) stops the command: never fall back to whatever other login is available.

## Pre-PR Checklist (HARD GATE)

**Before creating ANY PR, run the full verification sequence. No exceptions.** Then, before calling the PR ready or requesting review, run the finishing passes and independent review in `jeeves-pull-requests`.

1. Run all quality gates: `lint`, `typecheck`, `test`, `build`.
2. In monorepos: run checks **from each package directory**, not just the root. Root-level runs may mask package-level failures due to config resolution differences.
3. Exercise the release path: check `release-it` hooks (or equivalent) in each releasable package — run the same commands (`lint`, `typecheck`, `test`, `build`) from the same cwd the release process uses.

If any step fails, fix it before committing. Do NOT create the PR and "note" the failures. Do NOT claim pre-existing failures without having actually run the commands first. Skipping this sequence is how we ship broken code and fabricate diagnoses.

- **Compare against the canonical template** when the repo's owner maintains one for its package type (ask the operator which it is). If the project is behind the template, update it to conform. If the template is behind the project, raise it with the template's owner.
- **Run `ncu --peer`** (npm-check-updates, installed globally) before any PR. Review the output. Update safe patches/minors. **Flag major version bumps for discussion** — never auto-apply `ncu -u` without reading what changed. Peer dep conflicts must be resolved, not ignored.
- When spawning sub-agents, include `ncu --peer` in the quality gate commands: `ncu --peer && npm run lint && npm run typecheck && npm run build && npm test`. The sub-agent should report `ncu` output and only apply updates that don't involve major bumps or peer conflicts.
- **Resolve ALL script warnings.** It is NOT acceptable to release code with outstanding warnings. They exist for a reason — fix them.
- **Typecheck/lint rules apply to ALL authored code**, including tests (no test `ignores`, no rules turned `off` for tests) and configs at project root (`eslint.config.ts`, `rollup.config.ts`, `vitest.config.ts`, etc.). Only generated code (e.g. typedoc output) should be excepted from code quality checks.
- **Never disable lint/typecheck rules** without surfacing it for discussion first. Disabled rules are a major code smell. If a rule must be disabled, document the rationale inline at the point of suppression. The one standing exception is narrow and test-only: see the hard gate below.
- **Multiple tsconfigs are a code smell.** Sometimes needed, but often they paper over poor configuration choices. Fix root causes rather than adding tsconfig variants.
- **In a TS repo, all scripts should be authored in TS** (not JS). Prefer execution with `tsx`.
- **Clean-room verify before calling a PR ready.** `git fetch`, check the pushed head out in a fresh worktree (`git worktree add <tmp> origin/<branch> --detach`, plus any untracked config the install needs, such as `.npmrc`), run `npm ci` (or the repo's equivalent clean install), then run every gate there; `git worktree remove <tmp>` afterwards. A long-lived checkout's gitignored artifacts (generated files, stale `dist/`, cached builds) hide failures CI will hit. A gate that only passes after some other script has generated a file is a repo bug: add a pre-script (e.g. `pretypecheck`) that generates it. If someone reports an error you can't reproduce, assume your cache is lying — not that they're wrong.
- Verify build, test, and lint pass after updates.

## Issue Hygiene

- **Always comment rationale when closing an issue without resolution** (duplicate, won't-fix, obsolete). The close action alone doesn't explain why.
- Reference the replacement issue/PR when closing as duplicate.

## Code Style

- Prettier is source of truth for formatting.
- Keep imports sorted per repo tooling.
- Avoid dead code.
- TSDoc `@module` or `@packageDocumentation` on every non-test module.
- First 160 chars of module doc should be high-signal: what it does, IO/side effects, traversal hints.

## eslint-disable is a HARD GATE

Never disable lint/typecheck rules without surfacing it for discussion first. Fix the code, don't suppress the warning. For test mocks, use properly typed partial objects (`Partial<RealType>`, typed `MockReply` interfaces) instead of `any`. Tests are code: lint rules apply to them too, so no test `ignores` and no rules turned `off` for tests.

- **Production code:** `eslint-disable` is forbidden.
- **Tests:** a single line may carry `eslint-disable-next-line <rule> -- <why>` only when all three hold: the test genuinely can't be written another way, the reason is given inline after `--`, and each such line is listed in the PR description. Never a file-wide or block `eslint-disable`.

## Git Merge Policy

- **No squash merges.** Preserve commit history.
- **PR reviewer:** Request review from the repo's human owner (`gh pr create --reviewer <login>`); ask the operator if you don't know who that is.

---

When working in a Jeeves instance's scripts repo, also read the instance's `jeeves-scripts` skill for repo-specific conventions.
