# Extending the tooling

Lint rules, other checks in `verify` and the list of harms a test may guard against grow and shrink with what the work shows. **A human approves each extension before it is applied.** Never add, widen or switch off one on your own judgement, and never squeeze a test into a harm that doesn't fit.

A stricter type, a schema or one source in the code you are changing is ordinary work and needs no such approval.

## What starts a proposal

- **A kind of test that keeps coming back** and that a rule could replace. This one matters most, because it removes tests.
- **A harm that fits no category**, found in a real bug or a real risk.
- **A bug that shipped.** The fix asks: which harm was it, and could a rule have caught it?
- **An entry that hasn't earned its place**: a rule or a harm that catches nothing, or mostly gets worked around. Propose its removal.

## What a proposal says

- The evidence: the bug itself, or the actual tests, by name. "Might be useful" isn't enough.
- What it adds, and which tests it removes.
- Why the existing rules and harms don't cover it.

Put the proposal to the human who owns the repo, and list it in the PR description.

## While you wait

The work goes on: open the PR without the rule and without the test, and say so there. Ask at once, and wait, only when the harm is serious enough that a human would want to hold the change for it.

## Where an approved extension goes

1. **In the repo that needs it**, in its own config, such as `eslint.config.ts`, with the evidence and the approval in a comment. The PR lists each extension separately.
2. **In the shared tooling** (such as `@karmaniverous/repo-tools`) only once several repos have added the same one. Moving it there needs a human's approval too, and the local copies then go.
