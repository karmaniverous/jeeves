# Extending the tooling

The automated checks of a repo, whatever they are, and the list of harms a test may guard against grow and shrink with what the work shows. **A human approves each extension before it is applied.** Never add, widen or switch off one on your own judgement, and never squeeze a test into a harm that doesn't fit.

A stricter type, a schema, or one source with its generated copy and the check on that copy is ordinary work and needs no such approval. Nor does a suppression that `jeeves-coding` allows in a test.

## What starts a proposal

- **A kind of test that keeps coming back** and that a rule could replace. This one matters most, because it removes tests.
- **A harm that fits no category**, found in a real bug or a real risk.
- **A bug that shipped.** The fix asks: which harm was it, and could a rule have caught it?
- **An entry that hasn't earned its place**: a rule or a harm that catches nothing, or mostly gets worked around. Propose its removal.

## When it is unclear whether we would mind a bug

Ask a human, rather than deciding it yourself.

- Ask **once per kind of bug**, not per test, with the questions together in the PR description. Give each a concrete example of what would break, and for whom.
- The work doesn't wait. Until the answer comes there is no test, and the PR says so. For access, secrets, deleting data and changes to live systems it is the other way round: write the test, and the human can throw it out.
- Record the answer in the repo's own agent instructions, such as `AGENTS.md`. A yes is the approval to add the harm there, and the test is then written. A no is recorded there too, as a kind of bug the human doesn't mind. Read that list before you ask, so that nobody is asked twice.

## What a proposal says

- The evidence: the bug itself, or the actual tests, by name. "Might be useful" isn't enough.
- What it adds, and which tests it removes.
- Why the existing rules and harms don't cover it.

Put the proposal to a human, and list it in the PR description.

## Removing a coverage gate

A gate that fails below a coverage percentage is such an entry wherever you find one: the percentage says which code ran, not whether a bug we would mind would be caught. A coverage report on demand stays useful, for finding risky code that nothing runs. Until a human agrees, leave the gate as it is and write no test just to meet it. If the right set of tests falls below it, ask at once and wait: the PR isn't ready while the gate fails.

Say in the proposal what takes the gate's place:

- The automated checks catch whatever they can, and no test repeats them.
- Every test names the harm it prevents and the bug it catches.
- The reviewer tries to delete each new test, and asks whether a bug we would mind has no test.

## While you wait

The work goes on without the extension, and the PR says so. Keep a test that earns its place until the rule replacing it is applied; leave out a test whose harm fits no category, unless it guards access, secrets, deleting data or changes to live systems. Ask at once, and wait, only when the harm is serious enough that a human would want to hold the change for it.

## Where an approved extension goes

1. **In the repo that needs it.** The PR lists each extension separately.
   - **A rule or other check** goes where that repo keeps its checks, with the evidence and the approval beside it.
   - **A harm** goes in the repo's agent instructions: a name, one sentence on what it means, and the bug that prompted it. A kind of bug that the human doesn't mind goes beside it in the same form.
2. **In what several repos share** (common tooling or instructions) only once several of them have added the same extension. Moving it there needs a human's approval too, and the local copies then go.

How a check is written, and how a test states its harm and its bug, is for the repo's own instructions to say. Where they don't, ask when you make the proposal, and state the harm and the bug in the PR. Where the repo has no agent instructions, propose starting them with the first harm, or the first kind of bug a human doesn't mind.
