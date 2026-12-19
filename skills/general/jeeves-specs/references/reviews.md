# Design and Dev Plan Reviews

How to review a version's design and its dev plan. The developer asks the questions below, often again after each round of answers (for example "do it again"). Answer every one in each pass. The skill's _Evidence and Decisions_ rules apply throughout.

## Design Review

### The Questions

1. **Internally consistent?** New decisions agree with each other and with the older decisions they don't supersede. No stale non-goals, and no section contradicts another.
2. **Externally consistent with the current version and related docs?** Every "as today" claim, name, limit, status code, error and config key matches the shipped docs and the code at the release tag. Claims about another repo or a dependency match that repo's code.
3. **Complete and consistent with respect to all decisions made in the chat?** Every conclusion the developer reached since the design started is recorded as a numbered decision and carried into the design text.
4. **Expressed as a coherent design, beyond a list of numbered decisions?** The version file states the design as the product will be (components, flows, interfaces, config, state, errors), with PlantUML diagrams wherever a flow, state or component layout carries it. A reader should not have to reconstruct the design from the decision log or answered questions.
5. **Buildable as written, leaving no open questions on the table?** An implementer could build it without asking anything. No TBD, no "either A or B", no "checked in task N".
6. **What are we missing?** Consumers, migrations, docs, security, failure modes: anything the change touches that the design doesn't mention.

### Each Pass

1. **Read in full.** Every file of the version under review, plus the Current Version docs each design section changes. Done when you can list every "unchanged from today" claim.
2. **Check against the source.** Done when every sentence that depends on code, a dependency or another repo cites source you read.
3. **Check live state.** Where a decision binds to real configuration or a real response shape, check it (an array response can't gain a sibling key; a stricter rule may lock out an existing user).
4. **Find consumers.** For every package whose API, schema or behaviour changes, find the repos that depend on it and the version ranges that won't admit the new version. Downstream work becomes an issue in that repo unless the developer puts it in scope. Add scope only when something will consume it.
5. **Security.** Any credential that could reach a returned URL, log or tool result; any endpoint still exposing what the design newly protects.
6. **Decisions.** Every developer statement has a numbered decision. Every design choice the developer hasn't ruled on is listed for ratification, never presented as their decision. Compatibility promises ("wire format unchanged") are checked against every field the design adds.
7. **Diagrams.** Render every PlantUML block and look at the output. A diagram that doesn't render, or doesn't match the prose, is a defect.

Leave dev plan sequencing and PR order alone while the requirements are still moving.

### Run Until Clean

Before presenting a version for approval, after a reset, and after the developer answers questions, run passes yourself until one finds nothing. Fix in open sections whatever needs no decision; route everything else as a question.

### Report

Lead with a verdict ("not yet buildable" or "no open questions"). Answer each of the six questions, then list:

- **Defects:** what would break, numbered, each with its fix.
- **Contradictions and gaps:** fixable without a decision.
- **Decisions needed:** numbered, each with the options and a recommendation. Put each question in full in the reply, not only in a linked file, and say why each repo or fact it names matters.
- **Checked and sound.**

### Apply the Answers

1. Record each answer as a decision and add a resolution note to the question it resolves (the skill's _Evidence and Decisions_).
2. Carry each decision into the design prose and diagrams, not only the decision log.
3. Make targeted edits (the skill's _Edit Discipline_).
4. File the downstream issues found in step 4 of the pass and link them from the scope's out-of-scope list.
5. Check every relative link and anchor resolves, render the diagrams again, and search the spec for every term the change removed.

## Dev Plan Review

Review the dev plan only once the requirements are locked: the developer has locked Scope and Architecture (split layout: Scope and Design; the Stage 2 lock). Until then the plan is a draft; say so, and ask whether to lock the requirements first.

The review groups the rows into **waves**, recorded with each row's footprint in the plan's Waves block (✏️ open, beside the append-only rows). The rows of one wave run as parallel threads, each on its own branch and PR; a wave starts once every row of the wave before it is done or dropped. Whether a wave's rows actually run at once is decided by the environment, not the plan: single-threaded where threads would share a working tree, the whole wave at once where each thread is isolated (the guide's Stage 3). The same plan serves both.

### The Questions

1. **Are its waves parallel-safe?** Every row has a footprint in the Waves block, and two rows share a wave only if they are independent in three ways:
   - **Files:** their footprints don't overlap. A shared file both rows would edit counts as overlap: `package.json`, the lockfile, a config schema, a hand-kept changelog, checked-in generated docs. Where such an overlap is small and unavoidable, the Waves block says which row rebases after the other merges, so the rebase is planned, not discovered.
   - **Code:** neither row builds on the other's unmerged code, or on an interface (a type, schema, API or CLI) the other changes. Otherwise the second row is written against a guess.
   - **Verification:** no manual check needs both rows' changes in one build. A check that does runs after the wave: its own row, in a later wave.

   Release, version bumps and release reconciliation stay out of the waves: they follow the last wave, serially, as the Release Sequence lists them. A row that can only run after the release (a post-release follow-up, closing issues) gets a Waves line with `after release` in the Wave column and, before the release gate freezes the spec, a Ticket (a backlog issue that tracks it from then on); those rows run, serially, once the release is out. A plan with one row per wave is single-threaded, and sound.

2. **Rationally and efficiently sequenced?** Lower layers before the layers built on them (types and schemas before the services and adapters that use them). A library release never waits on a downstream repo: components depend on the library, never the reverse, so the library's gates contain no downstream feature. Code-level gates and manual checks run before docs, finishing passes and independent review, so a failure doesn't force a re-review. Release reconciliation and closing issues come after the release. Each row sits in the earliest wave its Depends On rows and its footprint allow.
3. **Complete with respect to all details raised in the spec?** Every design subsection (code, schemas, config, docs, guides, skills, tests, migrations, manual steps, post-release follow-ups) maps to a task. Each test sits in the task whose code it tests. Every manual step names the person who does it.
4. **Does it minimize PR count, with each PR small enough to fit in the agent's context window?** Fewer PRs is better, as long as each PR, with its gates and the `jeeves-pull-requests` finishing passes and independent review, still fits in the context window of the model doing the work. Calibrate from the repo's recent PRs (additions, deletions, changed files, and which finished cleanly in one session), size the groups to match, and state the range in the Dev Plan's introduction.

### Report

Answer each question yes or no, then list the changes that would make it yes: rows to add, reorder, merge or split, footprints to correct, and rows to move between waves, with the reason for each. Give the proposed Waves block in full.
