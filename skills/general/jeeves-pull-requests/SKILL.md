---
name: jeeves-pull-requests
description: >
  Finish and review a PR before human review: SOLID/DRY, test adequacy, deleting tests, docs sync, gates, CI, independent subagent review, PR description.
---

# Finishing and Reviewing a PR

A PR is not called ready, and no human review is requested, until every pass below has run on the pushed head and the independent review is posted and answered. The review is your own: run it yourself rather than waiting for an external reviewer.

The coding rules themselves are in `jeeves-coding`; what to build is in `jeeves-specs`. This skill is the finishing procedure that proves a change meets them.

Keep a notes file from the start (passes done, SHAs, tests added and deleted, review id, thread outcomes). Long tasks lose older tool output; resume from the notes.

**Passes certify a SHA.** Any later commit (review fixes, gate fallout, a rebase, someone else's push) gets passes 1-3 again over `git diff <certified>..HEAD` before the PR is called ready.

## Finishing passes, in order

### 1. SOLID/DRY over the diff

Read every file in `git diff --name-only origin/main...HEAD`.

- One responsibility per module and function; no file over 300 lines.
- Logic that appears twice belongs in one place. Look across the whole diff, including logic duplicated between new and existing code.
- Changes here are behaviour-preserving refactors: the suite passes unchanged before and after.
- List any export added, renamed or removed, and check downstream consumers before removing one.

Done when the findings (or "none") are in the notes.

### 2. Test adequacy

`jeeves-coding` ("Adequate coverage") defines adequate and gives the three questions each test has to answer. Read the harms, and the kinds of bug a human doesn't mind, in the repo's agent instructions first. Look in both directions: a bug we would really mind that nothing catches, and a test that could go.

- **Every test earns its place.** Put the three questions to each test the diff adds or changes, starting with the first: would another automated check catch this bug? Remove the test if so. Look for tests to delete in the touched test files too.
- **A repeated kind of test is a missing rule.** Name what would replace the category (an automated rule, a type, a schema, or one source with any copy generated from it), and make or propose it as `jeeves-coding` says ("Turn a category of tests into a rule"). A bug that shipped raises the same question: could a rule have caught it?
- **Coverage is a map, not a target.** Where the repo can report coverage, use it for the touched files, to find behaviour you forgot. An uncovered branch needs no excuse, and a test only if we would mind its failure. An uncovered fallback arm is often dead code: where it is, remove it instead of testing it, and tighten the types where the language checks them.
- **Code in worker threads or child processes.** Coverage tools can miss code that only runs in a worker thread or a child process, so a touched file can read low (or its gaps hide) while its tests pass. Don't trust the report's totals for it: find out which changed paths really run, and judge them as above.
- **No trivial tests.** In the same read, remove every test and assertion that is trivial under `jeeves-coding` ("No trivial tests"), and those where a mock returns what it was told to. When removing an older test, first break the code that builds the value it checks: if nothing else fails, put the three questions to that code. Collapse copy-pasted cases into table-driven tests.
- **No coverage gates.** Propose removing any you find, as `jeeves-coding` says ("Extending the tooling"). Until a human agrees, never lower, bypass or remove one, and never write a test only to meet one. If the right set of tests falls below it, ask and wait.

Done when the notes hold the tests added, each with its bug and harm, the tests deleted, and any rule to propose. The independent reviewer then tries to get rid of each new test.

### 3. Docs in sync

README, guides, skills and TSDoc describe what the code now does.

- Capture real behaviour (`--help`, the built `.d.ts`), not memory of it.
- Every example still runs or typechecks; links resolve.
- Remove documentation of anything removed.
- **Content in code is a finding.** A document read in its own right (a skill, a guide, server instructions, always-on rules) written in a string or template literal belongs in `.md` files, per the Content rule in `jeeves-coding`.
- **One value, every mention.** When the change alters a default, an option or a behaviour, `git grep` the repo (and any downstream repos the change names) for that value and option: every README, guide and skill mentioning it gets the same fix, not just the one you were in.
- The changelog is generated: never edit it by hand.

Done when the docs changed (or "none needed", with why) are in the notes.

### 4. All gates

The repo's lint, typecheck, tests, build, and any dead-code, docs or audit scripts it has, run in a clean-room worktree as `jeeves-coding` describes. Zero errors and zero warnings, tests included. No type suppression, and no `eslint-disable` beyond `jeeves-coding`'s narrow test-only exception.

### 5. CI green on the pushed head

Push, then wait for every check on that SHA.

## Independent review

Run it after the finishing passes, on a pushed head.

1. **Brief a fresh reviewer.** Spawn a subagent with a clean context (never the authoring subagent, never a fork of its transcript). Give it: the repo, PR number, base and head SHAs, the governing spec section, the coding standards (`jeeves-coding`), and the severity scale **bug / should-fix / nit**. It changes nothing on the branch until the review is posted and states in the review that it didn't author the change.
2. **Review the whole diff** (`git diff origin/main...HEAD`) and the code it relies on, against the spec line by line. Each finding: severity, `path:line` at the head SHA, what is wrong and why. A trivial test is a should-fix, and so is any test that doesn't earn its place. A missing test is a finding only when it names the bug that would get through and why we would mind; if a rule could catch it, propose the rule. A rule, check, harm or kind of bug a human doesn't mind that is added, widened or switched off without a human's approval is a bug, unless `jeeves-coding` ("Extending the tooling") says it needs none. Also record what was checked and holds.
3. **Try to get rid of every new test**, and of every case or assertion added to an old one for a new bug, in a throwaway worktree:
   1. Put the bug that the test claims to catch into the code, as someone could plausibly make it, with no leftovers that a check would trip over. Undo it before the next test. If no bug is named for the test, either where the repo's instructions say or in the PR, it should go.
   2. Run whatever other automated checks the repo has, without the tests. If one of them fails, the test should go.
   3. Run the test. If it passes, it should go: it doesn't catch what it claims to. If nothing else catches that bug and we would mind it, report a missing test too.
   4. Run the other tests that reach that code. If one of them fails too, one of the two is probably surplus: name the one to delete, or say why both stay.

   A test that should go is a should-fix finding. Then ask the opposite: does a bug we would mind have no test, and no other check that catches it? Where it is unclear whether we would mind, and the repo's agent instructions have no answer, add the question to the PR's list; a test for access, secrets, deleting data or changes to live systems stays until the answer.

4. **Post one GitHub review** with event `COMMENT` (an author can't approve or request changes on their own PR), `commit_id` = the head SHA, inline comments on the RIGHT side, and a summary with counts per severity and a "what checked out" list. Use a dry-run-first script to post it.
5. **Fix or answer every finding.**
   - A fix is its own commit. Where the bug earns a test, add one and show that it fails with the fix stashed and passes with it (record both). A fix to content or a declaration has none, with the exception in `jeeves-coding`.
   - A finding not fixed gets a technical reason.
6. **Reply to every thread** with the fixing SHA or the reason. Resolve fixed threads; leave declined threads open with the reason.
7. **Re-certify.** Run finishing passes 1-5 over the fixes. Commits after the review get a further independent review of `git diff <reviewed>..HEAD`.

## PR description

Write it from evidence, not intent:

1. A table mapping each scope item to where it lives and the test that guards it, with the bug it catches and the harm (unless the repo's instructions put them elsewhere), or why it needs none, such as "No test: text only".
2. Each finishing pass's result: SOLID/DRY findings, docs changed, gate results with test counts.
3. One line on tests: how many were added, deleted, and thrown out by the review.
4. The independent review: link, findings fixed / answered.
5. Anything left for the owner to decide, the questions about bugs we may or may not mind (one per kind, each with an example), any extension of the tooling, proposed or approved (each listed, with its evidence), and any test-only lint suppressions (each listed, as `jeeves-coding` requires).

Rewrite the description whenever the pushed state changes; a stale description is wrong.

## Done when

Every pass is reported against the current head SHA; the review is posted, every thread replied to and every fixed thread resolved; gates and CI are green on that head; the description matches it. Only then call the PR ready and request the owner's review. Merging and releasing stay with the owner.
