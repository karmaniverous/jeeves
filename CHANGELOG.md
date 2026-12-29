# Changelog

All notable changes to this project will be documented in this file.

## [0.18.2] - 2026-12-29

### 📚 Documentation

- *(skills)* Say what a trivial test is, and stop asking for one
- *(skills)* Define adequate test coverage as the smallest set needed
- *(skills)* Put lint and types before tests
- *(skills)* Say how to keep one source of a text
- *(skills)* Close the gaps an independent review found
- *(skills)* Try to get rid of each new test in review
- *(skills)* Make the four review steps harder to misapply
- *(skills)* Say how the tooling extends itself, with a human's approval
- *(skills)* State the test principles without naming tools
- *(skills)* Align the review steps with the coding skill
- *(skills)* No coverage gates, and what takes their place
- *(skills)* Say what to do when a coverage gate blocks a PR
- *(skills)* Ask a human when it is unclear whether a bug matters
- *(skills)* Keep a repo's own harms in its agent instructions
- *(skills)* Assume no particular tool in the rules about tests

### 🧪 Testing

- Compare the recordings without their descriptions
- Check that every description reaches the document and the tools
- Notice a standard field that loses its description

## [0.18.1] - 2026-12-25

### 🐛 Bug Fixes

- *(patch-openclaw)* Restore the watcher-first tool order on OpenClaw 2026.9.33 and later
- *(patch-openclaw)* Match the keys declaration only right after its own object

### 🧪 Testing

- Take test limits from repo-tools, and stop tests failing on a busy machine (#220) ([#220](https://github.com/karmaniverous/jeeves/pull/220))
- Remove pointless tests and loop the shipped-skill checks

### 📦 Dependencies

- *(deps)* Update @karmaniverous/repo-tools to 0.3.0 (#218) ([#218](https://github.com/karmaniverous/jeeves/pull/218))
- *(deps)* Update @karmaniverous/repo-tools to 0.3.1 (#219) ([#219](https://github.com/karmaniverous/jeeves/pull/219))
- *(deps)* Update @karmaniverous/repo-tools to 0.4.0 (#221) ([#221](https://github.com/karmaniverous/jeeves/pull/221))
- *(deps)* Update @karmaniverous/repo-tools to 0.4.2 (#222) ([#222](https://github.com/karmaniverous/jeeves/pull/222))
- *(deps)* Update the MCP SDK, fastify and knip dev dependencies

## [0.18.0] - 2026-12-23

### 🚀 Features

- [**breaking**] Require Node 24.22.2, and take the tooling and CI from repo-tools and karmaniverous/ci (#216) ([#216](https://github.com/karmaniverous/jeeves/pull/216))

Node 22 is no longer supported. Upgrade to Node 24.22.2 or later; the jeeves CLI exits at startup on anything older.



### 📚 Documentation

- *(skills)* Review fixes for the hoisted skill text
- Add John Galt Services line to README footer
- Standardize README footer

## [0.17.2] - 2026-12-19

### 🚀 Features

- *(jeeves-specs)* Run dev-plan rows in parallel waves (#213) ([#213](https://github.com/karmaniverous/jeeves/pull/213))

## [0.17.1] - 2026-12-16

### 📚 Documentation

- *(skills)* Jeeves-specs procedures respect locked sections; reference links tested (#209) ([#209](https://github.com/karmaniverous/jeeves/pull/209))
- *(skills)* Hoist Skill Workshop rules: session-model verification skill, shared-CI rule, release install checks

### 🔧 Build & CI

- Remove obsolete cloud sync workflow (#210) ([#210](https://github.com/karmaniverous/jeeves/pull/210))

## [0.17.0] - 2026-12-14

### 📚 Documentation

- *(skills)* Jeeves-specs review questions, plan execution and release reconciliation
- *(skills)* Jeeves-specs procedures keep append-only and Lock Log rules
- *(skills)* Jeeves-specs procedures agree on Open Questions, issue closing, archiving and the plan-review lock
- *(skills)* The guide's section table resolves Open Questions with a note
- *(skills)* Review fixes: archive links written at the freeze, resolution notes everywhere
- *(skills)* Archived version files keep their content; only relative links are repointed on the move
- *(skills)* Archived version files move unchanged; link repointing left to the owner
- *(skills)* Archived version files keep working links: a named exception to the lock
- *(skills)* Edit Discipline step 2 names the archive-move exception too

### ⚙️ Chores

- Restore the lefthook scripts' file mode

### 📦 Dependencies

- *(deps)* Update dependencies within peer constraints

## [0.16.0] - 2026-12-10

### 🚀 Features

- *(skills)* [**breaking**] Group skills by where they run; split jeeves-platform

a consumer that reads a skill by path (packageSource)
must use skills/general/<name>/ instead of skills/<name>/.


- *(skills)* [**breaking**] Three skill folders wired separately; jeeves-* names

skill folders and three skill names changed; a
consumer reading a skill by path uses skills/<group>/<new name>/, and
hosts need `jeeves skills install` (run by install and update) to
rewire.



### 🐛 Bug Fixes

- *(skills)* Search an extraDirs root's nested skills/ 6 levels deep
- *(skills)* Review nits — Windows-safe depth guard, doc placement, wrapping, instance-only pointers
- *(skills)* Any root's nested skills/ folder is searched 6 levels below itself

### 🔨 Refactoring

- *(skills)* Split skillsModel and shipped-skills guards; test gaps

### 🧪 Testing

- *(skills)* Run per-skill guards on grouped skills too
- *(skills)* Every shipped skill is named jeeves-*
- *(skills)* Host-only guard covers jeeves config and bootstrap files
- *(skills)* Paired tests for skillsEntries, Windows paths included
- *(skills)* Nested skills/ exemption applies only directly under an extraDirs root

## [0.15.0] - 2026-12-08

### 🚀 Features

- *(catalog)* One tool-settings shape; defaulted fields optional at every depth

### 🐛 Bug Fixes

- *(catalog)* Defaults in nested discriminated unions; tighter walk (pass 2)
- *(plugin)* Explicit timeoutMs: undefined keeps the default timeout (review)
- *(catalog)* Review nits: wrapper boundary, presets test, docs (review)

### 📚 Documentation

- Tool settings, defaulted fields, tool naming; migrating to 0.15

### 🧪 Testing

- *(plugin)* Pin the status probe's 5 s timeout; docs: wrapper boundary (review 2)

### ⚙️ Chores

- Removed cross-env

## [0.14.0] - 2026-12-07

### 🚀 Features

- *(mcp)* AllowedOrigins '*' turns off the Origin check on /mcp
- *(openapi)* Optional oauth2 authorization-code scheme

### 🐛 Bug Fixes

- *(mcp)* Refuse an allowedOrigins string other than '*' (review)

### 🔨 Refactoring

- *(openapi)* Prepared oauth2 holds each entry's alternative

### 📚 Documentation

- AllowedOrigins '*', the oauth2 OpenAPI option, migrating to 0.14
- *(openapi)* A complete oauth2 options example
- *(tsdoc)* Rewrap the /openapi entry point summary (review)
- *(readme)* Point to Migrating to 0.14; the two new options (review)
- *(tsdoc)* Wrap the new modules' summary lines (review 2)

### ⚙️ Chores

- Keep Prettier off the 0.13.0 OpenAPI baseline (review)

### 📦 Dependencies

- *(deps)* Patch and minor updates from ncu --peer

## [0.13.0] - 2026-12-03

### 🚀 Features

- /build markdownPlugin, /markdown types and /content entry point
- *(content)* Content recipes and composeContent (spec 5.5)
- *(api)* RedactConfig and a redact option on the config handlers
- *(mcp)* Selected tools' credential headers; dynamic instructions and skill
- *(cli)* CreateServiceCli(descriptor, { catalog }) sends credentials
- *(config)* ConsumersSchema and ConsumerConfigs; refuse the marker at consumer $secrets without the redact option (Q18)
- *(cli)* [**breaking**] Consumer config replaces jeeves-server plugin key handling; --server-plugin-key removed

--server-plugin-key and server.pluginKey in --plugin-config
are removed, with the CLI's built-in handling of jeeves-server's keys._plugin
(serverPluginKey.ts, serverKeySync.ts, serverConfigWrite.ts). jeeves-server
only (Decision 100): jeeves-server-openclaw 3.17 declares its key as consumer
config; keep hosts with an older server plugin on the 0.12 CLI.


- *(content)* An explicit global root is the only candidate (Q23)
- *(mcp)* Return 2xx text/* tool results raw (Q22)
- *(cli)* Per-command --api-key and ServiceCliOptions.apiKey (Q25b, Q25c)
- *(mcp)* /mcp/testing entry point and the MCP client optional peer (Q25a)

### 🐛 Bug Fixes

- Review findings (YAML-ambiguous keys, fixed 0.12.0 fixtures, virtual ids)
- *(content)* Settle npm root -g on its own timer (review)
- *(content)* A name starting with two dots is inside the package (review)
- *(content)* Let go of a timed-out npm so the process can exit (review)
- *(api)* RedactConfig copies with JSON semantics (review B1)
- *(cli)* Remove the URL-encoded key from service CLI errors (review S2)
- *(api)* Apply response counts the raw config's $secrets (review N1)
- *(mcp)* Tool errors before credentialHeaders; warn on a lost request text (review N2, N3)
- *(api)* RedactConfig copies by a JSON round trip (review 2)
- *(api)* RedactConfig root toJSON returning undefined; lint (review 3)
- *(cli)* Slice schema refuses enum/const beside other constraints, mixed or non-primitive values, and required fields outside properties (review 1)
- *(cli)* Slice writer refuses a file gone invalid without echoing it; lock scope documented (review 1)
- *(cli)* An update leaves dropped fields unvalidated, with the notice, under additionalProperties false (review 1)
- *(cli)* Manifest check says why it can't read the installed configSchema (review 1)
- *(cli)* Refuse enum with const, defaults/secrets outside properties and prototype names; schema defaults can't hide required fields (review 2)
- *(cli)* A closed slice schema without properties lists none, so its defaults and secrets are refused at the declaration (review 3)
- *(cli)* One listedProperties rule for the declaration and the update path; issues name the full field path (review 4)
- Address review 1 of PR 188 (mcpClient options, frozen INITIALIZE, clash TypeError)
- *(mcp)* RpcTo takes { headers, path } like mcpClient (review 2)
- Review 3 and first-adopter findings (strict test-kit options, hint keySent, blank keys)
- Review 4 of PR 188 (no key hint on unkeyed commands, guide example seed)

### 🔨 Refactoring

- *(cli)* Close unreachable arms in the slice schema, declaration and plan; test array/object enum types (coverage)
- *(catalog)* One isCatalog check for option schemas
- Review 5 nits (error lists the schema keys; hint TSDoc)

### 📚 Documentation

- Content rule in jeeves-coding, Markdown Content guide, README and TypeDoc
- Recipes, contexts and content packages in the content guide
- FileSource paths in shared recipes (review)
- A nested package.json sets the fileSource base (review)
- Redaction, credentialHeaders, dynamic /mcp text, service CLI catalog
- *(mcp)* [**breaking**] /mcp forwards only the selected tools' credential headers by default

jeeves-server only (Decision 100): a header declared only on
non-tool routes (jeeves-server's X-API-Key) is no longer forwarded to tools.


- Consumer config lock scope, schema rules, update rule; migrating-to-v1 notes the 0.13 removal (review 1)
- Consumer config schema rules; drop a dead README link in migrating-to-v1 (review 2)
- Consumer config update rule covers schemas without properties (review 5)
- *(skills)* Jeeves-design learns split, versioned specs
- *(guides)* Building-a-component-plugin covers the component pattern
- *(skills)* Jeeves-coding and jeeves-platform point to the component pattern guide
- *(guides)* Migrating-to-0.13
- README final pass for 0.13.0
- /status extras belong in health, not top level (review 1)
- *(skills)* Split-spec templates point to shipped skills and name Theme; archive at reconciliation (review 1)
- *(skills)* Jeeves-design says the version file is archived at reconciliation (review 2)
- *(guides)* First-adopter findings (wildcard alias, recipe dependency, optional parts, CLI change)
- Replacement service CLI commands are dropped or kept on purpose; archive at reconciliation everywhere (review 3)
- *(tsdoc)* Document the /mcp/testing types and ServiceCliOptions as interfaces
- Rename the component guide to Building a Component (Q24); document Q22-Q25

### 🧪 Testing

- Check:packed stages for /content, /build and /markdown
- MarkdownPlugin leaves an id whose query ends in .md alone
- *(content)* Close coverage and mutation gaps in composeContent
- *(content)* Co-located tests for readPart and missingParts (review)
- *(content)* ReadPart rejects a link out of the package (review)
- Close mutation survivors; drop equivalent guards
- *(cli)* An unreadable parent config fails with a passed value even when the plugin has one (mutant S5)
- *(cli)* Declaration rules tested on an open schema so each fails for its own reason (mutants D3, D5)
- /mcp/testing error paths; unkeyed commands never call resolve

### 🎨 Styling

- *(cli)* Sort createServiceCli imports

### 🔧 Build & CI

- Export ./package.json; check:packed proves composeContent

### ◀️ Reverts

- Hold cross-spawn 8 for 4.0.0 (Node floor is breaking)

### ⚙️ Chores

- Update knip and rollup (minor)

### 📦 Dependencies

- *(deps)* Cross-spawn 8, drop @types/cross-spawn
- *(deps)* Rollup 4.69.3

### 💼 Other

- Npm audit fix

## [0.12.0] - 2026-11-29

### 🚀 Features

- *(mcp)* Add the /mcp entry point: an MCP endpoint generated from the catalog
- *(catalog)* Binary request bodies, per-entry body limits, wildcard replies (#176)
- *(mcp)* Build tool definitions once; fixed inputs
- *(mcp)* Required authenticate, header-only credentials, body limit
- *(mcp)* Image results (#175)

### 🐛 Bug Fixes

- *(check-packed)* /mcp probe passes the required authenticate
- Review findings (empty binary body, malformed wildcard types, cookie never forwarded, maxImageBytes applied, client body check)
- *(lint)* Use zod error param instead of deprecated message

### 🔨 Refactoring

- Split wildcard replies, binary routes, serializers and MCP tool preparation into modules; cover remaining branches

### 📚 Documentation

- Document the /mcp entry point and its optional peer
- MCP duty split, authenticate, fixed, image results, binary bodies, confirmation; check:packed covers image and upload
- *(catalog)* Document rawBody fields

### 🧪 Testing

- *(packed)* Prove /mcp from the tarball with its peer installed
- Type the wildcard test handler's headers

### 💼 Other

- Updated dependencies

## [0.11.1] - 2026-11-23

### 📚 Documentation

- Jeeves-coding dependency-update test breaks and clean-room worktree verify
- Address review of #171 (reference genericity and link tests, shim limits, worktree from pushed head)
- Address follow-up review of #171 (shim forms, link parsing, ../ pack paths, mock reset)
- *(content)* SOUL gates for asking the owner in full and stopping moved work
- *(content)* Address review of owner gates (ask before saying an answer is needed, report anything sent)
- *(content)* Move owner-conduct rules from SOUL to AGENTS; slim AGENTS (merge heartbeat into cost, tighten wording)
- *(content)* Address review (merged-branch next step, heartbeat termination must, owner-question gate wording)

### 🧪 Testing

- Use real Response and Stats instances in mocks; type the runSkills default
- Cover runPostPluginSteps default steps

### ⚙️ Chores

- Update dev dependencies, basic-ftp override and esbuild install-script approval

## [0.11.0] - 2026-11-11

### 🚀 Features

- Trust errors by definition (defineError)

### 🐛 Bug Fixes

- Keep the message of a deliberate 5xx
- Config apply 500s without internals
- No raw errors in apply warning or health status
- Deliberate means own statusCode; review 5857419273
- Re-review of 8567583
- Final review of cafd5d2

## [0.10.0] - 2026-11-11

### 🚀 Features

- [**breaking**] Catalog apps return Fastify's standard error body

error bodies of catalog routes, core's config handlers and
the client error message change shape; formatValidationError is removed.


- Drop the code of an undeclared 5xx crash

### 🐛 Bug Fixes

- Review 5853988629
- Re-review of eb5b37f

### 💼 Other

- Updated dependencies

## [0.9.2] - 2026-11-10

### 🚀 Features

- Catalog entries accept PATCH

### 🐛 Bug Fixes

- Review 5837502032

## [0.9.1] - 2026-11-10

### 📚 Documentation

- *(skills)* Add worker-thread coverage, every-mention docs and Node-switch skill rewiring checks
- *(skills)* Say why managed blocks are refreshed after a Node switch; tighten README wording

## [0.9.0] - 2026-11-04

### 🚀 Features

- Core request validation; fastify and zod-openapi optional peers
- [157] feat: CatalogClientError keeps response headers and retryAfterMs

Spec 5a.5: every error built from a received response (non-2xx, or a 2xx body that fails its schema) carries the response headers, and retryAfterMs parsed from Retry-After (delta-seconds, or an HTTP date relative to now, never negative; the date branch requires a leading day name because V8's Date.parse also accepts e.g. -5 or 1.5). Absent at status 0. Additive; the parser is internal.

### 🐛 Bug Fixes

- [157] fix: independent review 5722842379

Retry-After: parse RFC 9110's three HTTP-date forms explicitly as GMT (asctime was read in local time), reject anything else (junk no longer becomes 0) and delta-seconds beyond a safe integer; parser in its own module with tests at a fixed now. Exact 400 issue tests (message and params), a params-slot test, ftpz-nowhere guard, check:packed installs peers at their peerDependencies range and walks node_modules for nested copies; stale Decision 88 comments.
- [157] fix: re-review 5722921996

RFC 850 two-digit years pick the latest century not more than 50 calendar years ahead (previously only ever stepped back); a leap second reads as second 59; the setTimeout cap note is on the public CatalogClientError.retryAfterMs and in both guides; check:packed's stage-0 walk takes its forbidden list from peerDependencies and matches scoped names; tests for the century and 50-year boundary, leap second, RFC 850 and asctime anchors and GMT, and an unsafe delta.

### 📚 Documentation

- Trim shipped skill descriptions to 160 characters

### 🧪 Testing

- Platform-neutral configRoot paths in configCommand.test

### 🔧 Build & CI

- Run build, tests and check:packed on pull requests

### ⚙️ Chores

- Widen fastify peer range to ^5

## [0.8.0] - 2026-10-31

### 🚀 Features

- Catalog model (defineCatalog, AuthSpec, errorBodySchema, queryArray, standardEntries)
- OpenAPI 3.1 document builder, writer and drift check
- Catalog-driven Fastify route registration and /openapi.json route
- Catalog request building, http transport and CatalogClientError
- Typed catalog client (createCatalogClient, ClientAuth)
- Catalog tool definition and tool result mapping
- Descriptor promptRules/skill and safeParse check; workspace path per #138
- Plugin toolset built on the catalog
- Bootstrap report names the source of each limit (#139)
- Component proxy discovery by name filter, service list and marker (#142)
- Skip OpenClaw steps when OpenClaw is not installed; atomic uninstall writes (#143)
- Jeeves-pr-review and aws-ssm-remote-ops skills; skill and AGENTS content
- Deprecate parseArgs, getArg and getChannelWorkspace; fix stale comments (#127, #144)
- RegisterCatalogRoutes logger option; validation issues keep Zod params (step 19, owner-approved)
- Export jeeves-server link-key functions from the root (#149)
- Bring the runnable argument parser up to jeeves-scripts-core's (#151)
- Add jeeves-server link-key functions (computePathKey, computeInsiderKey, computeOutsiderKeyWithExpiry)

### 🐛 Bug Fixes

- *(release)* GitHub release notes and changelog use the new version tag
- Handler results keep literal statuses in registerCatalogRoutes
- Client wraps body-read, JSON and credential failures as status-0 errors (review #1)
- App error-handler replies bypass the catalog response schemas (review #2)
- Route registration errors reject registerCatalogRoutes (review #3)
- Invalid tool input names each field and reason (review #4)
- Request input follows the body's unknown-key mode (review #5)
- Optional-input check without an empty object type
- CreatePluginToolset names a missing standard entry (review #10)
- App error-handler replies keep strings and content type (re-review #1)
- A typed body catchall checks unnamed fields (re-review #2)
- Rule 8 lowercases only the media type (re-review #4)
- ResolveWorkspacePath falls back to OpenClaw's default silently (step 17, owner-approved)
- Declarations built in one run so Catalog is declared once (step 19 core defect)
- Make fastify, fastify-type-provider-zod and zod-openapi dependencies
- Close entry-guard gaps found in step 21 review
- Follow-up review nits (entry table test, probe, guard wording)

### 🔨 Refactoring

- One function per catalog rule, shared schema helpers, DRY packed-consumer script
- One leading-~ expansion; cover drift lines only the generated document has
- CatalogToolSelection derived from its schema (review #6)
- OpenAPI builder uses isTextContentType (review #11)
- CatalogToolSelection derived from the exported options schema (review #6 follow-up)
- CatalogPluginToolOptions extends CatalogToolSelection (re-review #3)
- *(crypto)* Share one HMAC helper; document link keys in README

### 📚 Documentation

- Allow narrow eslint-disable-next-line exception in tests
- 0.8.0 README, migration guide and endpoint-catalog guide
- Lint-exception wording consistent across review skill and instructions (review #15)
- Endpoint-catalog guide reflects the review fixes
- Guide covers app error replies, registration errors and rule 8 wording (re-review #4, #5)
- Jeeves-pr-review no longer mentions Copilot

### 🧪 Testing

- Capture 0.7.0 baselines for the root export surface and standard plugin tools
- Discovery ports without calling the real npm
- 0.7.0 type compatibility for every root export
- Entry-point export lists match spec 5.1
- Commit the type-compat generator; drop the duplicate 0.7.0 declarations (review #12, #13)
- Negative type assertions without @ts-expect-error (review #14)
- App-set content type on an object error reply is kept (re-review #1)

### 🔧 Build & CI

- Add catalog, openapi and fastify entry points with optional peers

### ⚙️ Chores

- Update copilot review instructions
- Dependency and audit updates
- Merge main (0.8.0-0 release commit) into feature/135
- Update copilot review instructions

### 📦 Dependencies

- *(deps)* Apply patch/minor dependency updates
- *(deps)* Fastify ^5.12.7, knip ^6.44.0

### 💼 Other

- Rule 2 treats routes differing only in parameter names as duplicates (review #7)
- Rule 8 keeps the type-level and runtime JSON checks in agreement (review #8)
- Client methods take no argument when an entry has no required input (review #9)
- One invalid-input error with field details (review #4 follow-up)
- Merge main: keep main's link-key implementation (#149)

main merged #149 as src/crypto.ts (same functions and output, fuller pinned-output tests); feature/135's duplicate src/linkKeys.ts, its test and README section are removed. package.json keeps feature/135's dependencies with main's dependency updates.

## [0.7.0] - 2026-10-14

### 🚀 Features

- *(plugin)* Default timeout for fetchJson/postJson with per-call override (#119)
- *(scripts)* Hoist parseRunnableArgs and retry helpers from jeeves-scripts-core (#126)
- *(cli)* Jeeves patch-openclaw hoisted from the scripts template (#121)
- *(cli)* Install and update run the OpenClaw patch step (#121)
- *(skills)* Ship jeeves-coding and jeeves-design from the package (jeeves-tools#207)
- *(skills)* Generic jeeves-platform in the package (jeeves-tools#207, jeeves-tools#221)
- *(skills)* Self-hosted jeeves-onboarding and checklist template (jeeves-tools#207)
- *(cli)* Jeeves skills install/uninstall/status with managed and self-hosted modes (jeeves-tools#207)
- *(cli)* Install, update, uninstall and status run the skills step (jeeves-tools#207)
- *(cli)* Bootstrap-file size report after install, --strict (#120)

### 🐛 Bug Fixes

- *(skills)* Jeeves-platform pointer line passes the fleet-content guard
- Complete 0.7.0 spec review gaps
- Address Copilot review on #128

### 🔨 Refactoring

- SOLID/DRY pass, upstream-fixed, test and docs gaps

### 📚 Documentation

- 0.7.0 guides and migration notes

### ⚙️ Chores

- *(release)* Tag-aware changelog, release notes and release name (#122, #123)
- Update dependencies

## [0.6.0] - 2026-09-29

### 🚀 Features

- [**breaking**] Static-only platform content; retire installer CLI and ComponentWriter (#108)

createComponentWriter, createPluginCli, patchConfig,
refreshPlatformContent, seedSkills, HEARTBEAT and component-version APIs,
updateManagedSection/removeManagedSection, SECTION_IDS and related exports
are removed; TOOLS_MARKERS is now LEGACY_TOOLS_MARKERS; parseManaged
requires markers and no longer returns sections. See
guides/migrating-to-v1.md.


- *(cli)* Install and update Jeeves plugins through the OpenClaw CLI
- *(cli)* Write plugin config in jeeves install
- *(cli)* Batch-file config writes, idempotent installs, declared hook grants, update fills config, uninstall removes plugins
- *(cli)* Keep the server pluginKey and jeeves-server keys._plugin in step
- *(plugin)* ValidateConversationHooks build check for declared conversation hooks
- *(cli)* Edit keys._plugin in place with jsonc-parser
- [**breaking**] Jeeves install no longer writes platform skills
- [**breaking**] Drop registryCache from the core config schema
- [**breaking**] Drop the spec templates from core
- [**breaking**] Drop the unused SKILLS_DIR export
- [**breaking**] CreatePluginToolset options argument is required
- *(service)* Manage existing Linux system units in place; fail fast without a user bus (#111)

### 🐛 Bug Fixes

- *(api)* Narrow jsonpath-plus 11 unknown result in config query
- Serialise stale lock takeover so a freshly re-taken lock is never deleted
- Redact JSON-escaped secrets in batch file output
- Retry config writes while freshly installed plugins converge
- Sweep pending plugin migrations before config writes and before each retry
- Write each plugin's config before its install, then sweep
- CreatePluginToolset calls the plugin's apiUrl, defaultPort only as fallback
- Declare @commander-js/extra-typings as a runtime dependency and guard .d.ts imports
- *(release)* Build after the version bump so dist inlines the published CORE_VERSION (#110)
- *(install)* Survive gateway reload stalls during plugin installs (#112)
- *(config-apply)* Write the merged raw config and keep the file mode (#113, #114)
- *(service)* System units via plain systemctl + polkit (no sudo under NoNewPrivileges); status names the unit (#115, #116)
- *(cli)* Hide expected transient OpenClaw warnings during install; restart notice only when a change was not applied live (#117, #118)

### 🔨 Refactoring

- [**breaking**] Make static platform content internal to the jeeves CLI

renderPlatformContent, upsertPlatformSection,
PLATFORM_SECTIONS, PLATFORM_SKILLS, PLATFORM_TEMPLATES,
BOOTSTRAP_FILE_MAX_CHARS, PLATFORM_SECTION_BUDGETS,
PLATFORM_CONTENT_TOTAL_BUDGET and their types are no longer exported.
Run `jeeves install` instead.


- [**breaking**] Remove createAsyncContentCache

createAsyncContentCache and AsyncContentCacheOptions
are no longer exported.


- Share isRecord, getErrorCode, getErrorMessage and exit formatting
- Drive per-plugin config, CLI options and id mapping from one descriptor table
- Separate plan building, step description and command-line formatting
- Share CLI run output, install options and service probing across commands
- Tidy module names, internal exports and stale docs
- Dedupe test fixtures (temp dirs, console capture, command deps, plugin ids)

### 📚 Documentation

- Jeeves CLI owns content and plugin install
- Plugin config options and new-box flow
- Batch-file writes, idempotent installs, declared conversation hooks, update config, uninstall removes plugins
- Server plugin key sync and the conversation hook build check
- Sync README, guides, skill, diagram sources and TSDoc with #109 code
- Regenerate diagram PNGs from updated PlantUML sources
- Core ships no skills; registryCache removed
- Regenerate diagram PNGs without the skills output
- Core ships no spec templates
- Regenerate managed-content-lifecycle diagram without templates
- Spec templates ship with the jeeves-design skill
- *(install)* Reference openclaw/openclaw#159698; test hook grant rides the single config write (#112)
- Config apply semantics; polkit-based service management and status detail (#113-#116)

### 🧪 Testing

- Cover plugin workflow gaps (runner errors, inspect specs, key sync, file-sourced pluginKey, server-write failure, deps wiring)
- Cover file lock races, managed block removal, frontmatter blocks, config query edge cases
- Cover install/uninstall/status command paths (content-only, default targets, responding services, memory hygiene)
- Remove duplicate and constant-only tests, make descriptor hook tests able to fail

### 🎨 Styling

- Apply prettier 3.9 union formatting
- *(tsdoc)* Keep a code span on one line (lint 0 warnings)

### ◀️ Reverts

- Revert "[108] feat(cli): edit keys._plugin in place with jsonc-parser"

This reverts commit 8e1c92c6d5f4c14770861db50e3bb0ad6889749d.

### ⚙️ Chores

- Delete stale root TOOLS.md snapshot
- Prettier --check . passes; silence rollup config-loader outputToFilesystem notice

### 📦 Dependencies

- *(deps)* Update all dependencies (peer-constrained)
- *(deps)* Approve lefthook install script in allowScripts
- *(deps)* Approve install scripts by package name

### 💼 Other

- Removed stan support

## [0.5.12] - 2026-06-11

### 🐛 Bug Fixes

- *(plugin)* Run npm install in extension directory (#103)
- *(api)* Accept explicit configPath in createConfigApplyHandler (#104)

### ⚙️ Chores

- Add copilot review instructions

## [0.5.11] - 2026-05-29

### 🚀 Features

- Hoist substituteEnvVars to core (closes #90)
- Hoist Slack file download fallback to platform content (closes #93)

### 🐛 Bug Fixes

- Reject Windows drive-letter paths on non-Windows platforms (closes #100)
- Validate drive-letter paths before resolve() in initFromOptions (closes #100)

### 🧪 Testing

- Add substituteEnvVars immutability test

### ⚙️ Chores

- Migrate changelog to git-cliff (closes #95)
- Update dependencies
- Update lefthook, fix lint from typescript-eslint 8.60

### 💼 Other

- Npm audit fix

## [0.5.10] - 2026-05-13

### 🚀 Features

- Bundle generic platform skills in seedContent (#94)

### ⚙️ Chores

- Add npm publish safety net (.npmignore + gitignore *.local)
- Add npm-pack-check CI workflow
- Move changelog generation to after:bump hook
- Update major deps (eslint-plugin-simple-import-sort 13, release-it 20, typescript 6)

## [0.5.9] - 2026-05-03

### 🚀 Features

- [85,86,87,76,79,72] feat: ComponentWriter lifecycle fix, staleness removal, Handlebars migration, content updates, docs

- Fix ComponentWriter reschedule race by adding explicit `stopped` flag (#85)
- Remove flawed memory staleness heuristics (staleDays, extractMostRecentDate) (#86)
- Migrate content templating from bespoke comment-conditionals to Handlebars (#87)
- Add handlebars runtime dependency for template rendering
- Tighten Slack threading rule to prohibit bot-initiated threads (#87)
- Add Post-Upgrade Maintenance guidance to Platform section (#76)
- Add Source Code Preference with devRepos config mapping (#79)
- Add devRepos to workspace core config schema and JSON Schema
- Update platform-overview.md with HEARTBEAT flows and dual-layer locking (#72)
- Remove staleness references from documentation and README

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

### 🐛 Bug Fixes

- Revert version bump (release is owner-controlled)
- Race condition in start() during finishing cycle, remove redundant nullish coalescing

### 🔨 Refactoring

- Hoist workspace config load to ComponentWriter cycle (DRY)

### 🧪 Testing

- Add restart lifecycle and devRepos schema coverage

### ⚙️ Chores

- Bump version to 0.5.9, update deps, fix lint warnings from updated eslint rules

### 💼 Other

- Npm audit fix

## [0.5.8] - 2026-04-22

### 🐛 Bug Fixes

- Resolve config apply path from registered override (#83) and downgrade transient fetch errors to concise warnings (#77)
- Traverse full error cause chain for transient classification

## [0.5.7] - 2026-04-15

### 🚀 Features

- Condense managed content and rewrite HEARTBEAT alerts

### 🐛 Bug Fixes

- Use dynamic budget in HEARTBEAT alert text

## [0.5.6] - 2026-04-08

### 🐛 Bug Fixes

- Serialize managed content writer cycle
- Preserve file lock safety for managed writes
- Prevent component writer cycle reentry

### 💼 Other

- Npm audit fix

## [0.5.5] - 2026-04-05

### 🐛 Bug Fixes

- Preserve dist/ subdirectory in plugin install layout

## [0.5.4] - 2026-04-05

### 🐛 Bug Fixes

- [**breaking**] Replace distDir param with importMetaUrl in createPluginCli

CreatePluginCliOptions.distDir replaced by
importMetaUrl. All plugin consumers must update their cli.ts.


- Validate dist directory exists before copying

### 💼 Other

- Npm audit fix

## [0.5.3] - 2026-04-05

### 🚀 Features

- V0.5.2 patch release

### 🐛 Bug Fixes

- Complete v0.5.2 spec implementation
- Address Gemini review feedback on PR #71

### 🔨 Refactoring

- SOLID/DRY pass across codebase

### 📚 Documentation

- Sync docs with v0.5.2 implementation

### 🧪 Testing

- Add missing test coverage for utils and workspace health

## [0.5.1] - 2026-04-03

### 🚀 Features

- Integrate memory hygiene into HEARTBEAT cycle (Phase 9)

### 🐛 Bug Fixes

- Add .js extension to test import (Gemini review)

### 📚 Documentation

- Update skill with HEARTBEAT memory integration

### 🎨 Styling

- Fix

## [0.5.0] - 2026-04-02

### 🚀 Features

- Node 22 runtime floor
- Keep managed blocks stationary and move cleanup warning inside block
- Escalate cleanup via gateway session spawn
- Shared workspace config loader and jeeves config command
- Memory hygiene + deployed jeeves skill (Phase 7)

### 🐛 Bug Fixes

- Address Gemini review — cross-contamination and orphaned markers
- Address Gemini review — remove redundant check, deduplicate escalation
- Address Gemini review — env guard, absolute paths, warn on bad config, dynamic output
- Address Gemini review — zero-budget guard, remove redundant replace

### 🔨 Refactoring

- Use semver.major() for Node version check
- Extract heartbeat cycle and cleanup scan from ComponentWriter

### 📚 Documentation

- Sync README and guides with v0.5.0 features

### ⚙️ Chores

- Remove Phase 5 files accidentally included in Phase 4 PR

## [0.4.7] - 2026-04-02

### 🚀 Features

- Plugin installer fix + utility hoist + getPackageVersion (#57)

### 🧪 Testing

- Fill test gaps for Phase 1 validation

## [0.4.6] - 2026-03-31

### 🐛 Bug Fixes

- Call init() before descriptor.run() in start command

## [0.4.5] - 2026-03-30

### 🐛 Bug Fixes

- Replace spawn recursion with descriptor.run in start command

### ⚙️ Chores

- Remove temp scripts
- Remove remaining temp scripts

## [0.4.4] - 2026-03-30

### 🐛 Bug Fixes

- Clean up temp files on failed atomic write + guard invalid semver in tests

### ⚙️ Chores

- Update dependencies

## [0.4.3] - 2026-03-29

### 🐛 Bug Fixes

- Config CLI tree and config apply wire format

## [0.4.2] - 2026-03-29

### 🚀 Features

- Add customMerge hook to createConfigApplyHandler

### 🐛 Bug Fixes

- Defensive nullish coalescing in customMerge test mock

## [0.4.1] - 2026-03-29

### 🚀 Features

- Phase 1 - descriptor schema, status handler, plugin CLI
- Phase 2 - service manager, config apply handler, writer migration
- Phase 3 - service CLI factory, plugin toolset factory
- Phase 4 - unified CLI with dynamic subcommand discovery

### 🐛 Bug Fixes

- Increase timeout for discoverComponents tests
- Address Gemini review comments

### 🔨 Refactoring

- Remove dead JeevesComponent types and extract shared test helper

### 🧪 Testing

- Add CLI integration tests for createServiceCli

### ⚙️ Chores

- Remove temp commit script

## [0.4.0] - 2026-03-29

### 🚀 Features

- V0.4.0 infrastructure (C2-C6, C8)
- C3 getBindAddress + C7 getServiceState
- C9 heading-based HEARTBEAT section writer
- C10 HEARTBEAT health orchestration
- C11 CLI writes initial HEARTBEAT + C12 AGENTS content update
- Proactive session-start bootstrap via AGENTS directive
- Proactive update alerts in HEARTBEAT

### 🐛 Bug Fixes

- Resolve commander ESM import failure in published CLI build (#41) ([#41](https://github.com/karmaniverous/jeeves/pull/41))
- Export all new v0.4.0 public API from src/index.ts
- Address Gemini review comments

### 🔨 Refactoring

- SOLID/DRY cleanup

### 🧪 Testing

- Orchestrator unit tests (10 cases)
- Fill coverage gaps

### ⚙️ Chores

- Pass all quality gates (lint, knip, typecheck)

### 💼 Other

- Npm audit fix

## [0.3.1] - 2026-03-25

### 🐛 Bug Fixes

- Remove double shebang from CLI entry point

### 🔨 Refactoring

- Move ALL_MARKERS to constants/markers.ts as single source of truth

### 📚 Documentation

- Add TSDoc to inline type properties in PluginApi and ToolResult

### 💼 Other

- Strengthen managed section content for 0.3.1

## [0.3.0] - 2026-03-22

### 🚀 Features

- Implement v0.3.0 dev plan — remove probing, SDK cleanup, content updates

### 🐛 Bug Fixes

- Remove dead code, replace Handlebars markers with HTML comments

### 🔨 Refactoring

- SOLID/DRY cleanup — extract fetchWithTimeout, remove deprecated re-export

### 🧪 Testing

- Close coverage gaps — fetchWithTimeout, statusCommand, template branches
- Remove trivial tests — type-assignability checks, tautological assertions

### ⚙️ Chores

- Remove temp script

## [0.2.0] - 2026-03-20

### 🚀 Features

- Phase 1 — Plugin SDK types and utilities
- Phase 2 — Managed content removal, semver fix, component versions
- Phase 3 — Config query handler with JSONPath support

### 🐛 Bug Fixes

- Patch tools.alsoAllow, read component versions in platform refresh, consolidate resolveWorkspacePath

### 🔨 Refactoring

- Extract shared fileOps (atomicWrite, withFileLock, constants) from managed section files
- Extract buildServiceRows from refreshPlatformContent
- Extract ManagedMarkers interface from inline types

### 📚 Documentation

- Update README and guides for v0.2.0 Plugin SDK

### 🧪 Testing

- Add 400 error path test for invalid JSONPath in configQuery

### ⚙️ Chores

- Remove stray _push.cjs helper script

### 💼 Other

- Npm audit fix

## [0.1.6] - 2026-03-18

### 🐛 Bug Fixes

- Inline CORE_VERSION at build time, add H1 titles to SOUL/AGENTS, merge Service Health into Platform table

## [0.1.5] - 2026-03-18

### 🐛 Bug Fixes

- Check config workspace before resolvePath (resolvePath returns cwd, not workspace)

## [0.1.4] - 2026-03-18

### 🐛 Bug Fixes

- Add resolveWorkspacePath to core (fixes writer writing to system32 when gateway cwd is C:\Windows\system32)

## [0.1.3] - 2026-03-18

### 🐛 Bug Fixes

- Inline content files at build time via rollup md plugin (fixes empty managed sections when bundled into consumers)

## [0.1.2] - 2026-03-18

### 🐛 Bug Fixes

- Use package-directory for content file resolution (fixes empty managed sections)

## [0.1.1] - 2026-03-17

### 🚀 Features

- Add async content cache helper for sync generateToolsContent

### 🐛 Bug Fixes

- Resolve package.json from dist/ via directory walk (fixes MODULE_NOT_FOUND when consumed as dependency)
- Use package-directory instead of hand-rolled package.json resolution

## [0.1.0] - 2026-03-17

### 🚀 Features

- Author content files for Tasks 11-15
- Core library foundation (Tasks 1-6a, 7-9)
- Tasks 10, 16-22 — refreshPlatformContent, CLI commands, integration tests

### 🐛 Bug Fixes

- Read CORE_VERSION from package.json instead of hardcoding
- Add DO NOT EDIT to markers, H1 title in section mode, fix tests to use constants

### 🔨 Refactoring

- Extract shared CLI defaults to cliDefaults.ts (DRY)
- Extract sortSectionsByOrder, use CLEANUP_FLAG constant (DRY)
- Refactor poem layout in soul-section.md

Reformat poem for clarity and add line breaks.
- Refactor OpenClaw description for clarity

### 📚 Documentation

- Author README, TypeDoc guides, fix all TSDoc warnings
- Rewrite README - Jeeves bootstraps an identity, not just plumbing
- First-person SOUL, move operational gates to AGENTS, README storytelling + pronouns + links
- README rewrite - tell the story, don't sell it
- Clarify OpenClaw vs Jeeves responsibilities
- Dynamic files, component onboarding narrative, restore haiku + footer
- Add PlantUML diagrams, front matter titles, team narrative, remove template diagrams
- Em-dash discipline - add AGENTS rule, fix misuse across all docs + content

### 🧪 Testing

- Remove trivial constant-assertion tests (ports, sections)

### 🔧 Build & CI

- Add top-level permissions to docs workflow (fix startup_failure)

### 💼 Other

- Initial commit
- Revise Genesis section and attribution wording

Updated the Genesis section and improved the attribution line.
- Update README with clearer installation and identity info

Rephrase installation instructions and improve clarity about Jeeves' identity and functionality.
- Update documentation links in README.md
- Updated settings
- White background instead of transparent
- Update project title in README with emoji
- Change header order in README.md
- Remove historical context from README

Removed historical context about the 1930s ports from the README.
- Update README.md
