# Design and Dev Plan Reviews

How to review a version's design and its dev plan. The developer asks the questions below, often again ("do it again") after each round of answers. Answer every one in each pass.

## Design Review

### The Questions

1. **Internally consistent?** New decisions agree with each other and with the older decisions they don't supersede. No stale non-goals, and no section contradicts another.
2. **Externally consistent with the current version and related docs?** Every "as today" claim, name, limit, status code, error and config key matches the shipped docs and the code at the release tag. Claims about another repo or a dependency match that repo's code.
3. **Complete and consistent with respect to all decisions made in the chat?** Every conclusion the developer reached since the design started is recorded as a numbered decision and carried into the design text.
4. **Expressed as a coherent design, beyond a list of numbered decisions?** The version file states the design in prose, as the product will be: components, flows, interfaces, config, state, errors. Use PlantUML diagrams wherever a flow, a state or a component layout carries the design. A reader should not have to reconstruct the design from the decision log or answered questions.
5. **Buildable as written, leaving no open questions on the table?** An implementer could build it without asking anything. No TBD, no "either A or B", no "verified in task N".
6. **What are we missing?** Consumers, migrations, docs, security, failure modes, anything the design doesn't mention but the change touches.

### Each Pass

1. **Read in full.** Read every file of the version under review, plus the Current Version docs each design section changes. Done when you can list every "unchanged from today" claim.
2. **Check against the source.** Verify each claim about the code, a dependency or another repo by reading the source at the relevant ref (the release tag for shipped behaviour, the default branch for work in progress), not the changelog or memory. Never leave a checkable fact for the implementer ("task 2 checks whether X exists"): check it now and state the result. Done when every library-dependent sentence cites code you read.
3. **Check live state.** Where a decision binds to real configuration or a real response shape, check it (an array response can't gain a sibling key; a strict rule may lock out an existing user).
4. **Find consumers.** For every package whose API, schema or behaviour changes, find the repos that depend on it and the semver ranges that won't admit the new version. Downstream work becomes an issue in that repo unless the developer puts it in scope. Add scope only when something will consume it.
5. **Security.** Any credential that could reach a returned URL, log or tool result; any endpoint still exposing what the design newly protects.
6. **Decisions.** Every developer statement has a numbered decision quoting them, with the date and time. Every design choice the developer hasn't ruled on is listed for ratification, never presented as their decision. Compatibility promises ("wire format unchanged") are checked against every field the design adds.
7. **Diagrams.** Render every PlantUML block and look at the output. A diagram that doesn't render, or doesn't match the prose, is a defect.

Leave dev plan sequencing and PR order alone while the requirements are still moving.

### Run Until Clean

Before presenting a version for approval, after a reset, and after the developer answers questions, run passes yourself until one finds nothing. Fix findings you can fix without a decision; report them.

### Report

Lead with a verdict ("not yet buildable" or "no open questions"). Answer each of the six questions, then list:

- **Defects:** what would break, numbered, each with its fix.
- **Contradictions and gaps:** fixable without a decision.
- **Decisions needed:** numbered, each with the options and a recommendation. Put each question in full in the reply, not only in a linked file.
- **Checked and sound.**

### Apply the Answers

1. Record each answer as a numbered decision quoting the developer with the date and time. Strike the answered question and point it at the decision (`~~Q4: …~~ → Decision 37`). Superseded or withdrawn entries keep their numbers; never renumber.
2. Carry each decision into the design prose and diagrams, not only the decision log.
3. Make targeted edits (see the skill's Edit Discipline), and log any change to an append-only entry in the Lock Log.
4. File the downstream issues found in step 4 and link them from the scope's out-of-scope list.
5. Check every relative link and anchor resolves, render the diagrams again, and search the spec for every term the change removed.

## Dev Plan Review

Review the dev plan only once the version's requirements are locked: the developer has locked Scope and Design. Until then the plan is a draft; say so, and don't review it.

### The Questions

1. **Is it single-threaded?** One task at a time, each starting from the merged result of the one before. No two tasks in flight on overlapping code.
2. **Rationally and efficiently sequenced?** Lower layers before the layers built on them (types and schemas before the services and adapters that use them). A library release never waits on a downstream repo: components depend on the library, never the reverse, so the library's gates contain no downstream feature. Code-level gates and manual checks run before docs, finishing passes and independent review, so a failure doesn't force a re-review. Release reconciliation and closing issues come after the release.
3. **Complete with respect to all details raised in the spec?** Map every design subsection (code, schemas, config, docs, guides, skills, tests, migrations, manual steps, post-release follow-ups) to a task. Each test sits in the task whose code it tests. Every manual step names the person who does it.
4. **Does it minimize PR count, with each PR small enough to finish in one context window?** Fewer PRs is better, as long as each PR, with its gates and the `jeeves-pull-requests` finishing passes and independent review, still fits in the current model's context window. Calibrate from data: list the additions, deletions and changed files of the repo's recent PRs, note which ones finished cleanly in one session, and size the groups to match. State the range you used in a note above the plan table.

### Report

Answer each question yes or no, then list the changes that would make it yes: rows to add, reorder, merge or split, with the reason for each.
