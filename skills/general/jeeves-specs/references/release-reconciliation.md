# Release Reconciliation: Procedure

The steps behind Stage 7 of the [spec-to-code guide](spec-to-code-guide.md). Use when the developer asks, for example, to "bring the spec into sync with the current version" or to "reset the spec for the next iteration".

## Before You Start

- **Confirm the release is published.** A release commit, tag and code-host release can all exist while the package registry still lacks the version (a publish step failed or is waiting). Check the registry directly, bypassing any cache (for example npm's `latest` dist-tag), and reconcile only once it names the version. If it doesn't, report what exists and what doesn't, and wait.
- **Take versions from tags.** In a multi-package repo, use the per-package tags. To find the first release containing a commit, list the tags that contain it, drop prereleases and take the lowest.

## Single-File Spec

1. **Inventory.** Read the header, the section list and every banner. Keep a notes file: delta per package, stale passages, progress.
2. **Build the delta** from the recorded version to the current tag, per package, checking each claim against the code at the tag (some shipped work never reaches the changelog). Separate stale wording (the spec describes an older shipped state) from shipped behaviour that is wrong (a bug or an Open Question, never an edit to Current Version). Note pre-existing gaps or duplicate numbers; never renumber.
3. **Archive first:** copy the spec byte for byte to `spec-v{version}.md` (the guide's Stage 7), and point the spec's "previous" reference at it.
4. **Propose, then draft and show.** First propose retiring the spec if the shipped Next Version leaves an empty Backlog and no Open Questions, or moving it to the split layout if it has passed about 600 lines (the guide's Stage 7). If the developer accepts a split, replace step 5 with the guide's split move, then Split Spec steps 2–4 (the docs check, the pointer rewrite with its Lock Log entries, the resolution-note check and the next version file). If the developer accepts retirement, fold what remains into the README or docs instead of step 5. Otherwise, draft and show the Current Version rewrite and the other Stage 7 changes. Write nothing to the locked Current Version until the developer approves. A request to reset for the next iteration is that approval.
5. **Apply** as targeted edits:
   - Fold the shipped Next Version content into Current Version, written as the product as it is, not as a change list, without task ids.
   - Keep the version's decisions in the spec's Design Decisions, adding "Superseded by" under older ones they replace. (They move to a decision log only when the spec moves to the split layout.)
   - Check every answered Open Question has its resolution note citing the decision, and append any that is missing (never strike or delete one). Add new backlog items found during implementation.
   - Reset Next Version to open with the backlog items the developer promotes; "not yet scoped" if none.
   - If the old Next Version is a merged but unreleased slice, Current Version still describes the last release; carry the slice into the new Next Version as "Phase 1 (done, PR #N)".
   - Re-lock Current Version, with a Lock Log entry for every state change.
6. **Verify:** locked sections and the Lock Log are byte-identical to the archive copy except approved changes; each decision appears once; every "Decision N" reference resolves; code fences are balanced; line endings are consistent. Compare the archive with the new spec word by word: every removed passage survives elsewhere or is superseded.
7. **Report** the changes, where the code contradicted the old spec, and the open issues whose fix shipped (fully or partly). Close them only when the developer says so.

## Split Spec

Steps 1, 2 and 7 above still apply; these replace steps 3–6:

1. Move the version file, frozen at the release gate, to `archive/`, unchanged but for its relative links repointed for the new folder and its code links pinned to the release tag.
2. Check the shipped guides, README and skills against the code at the release tag (every registered entry point and config key is documented). File each mismatch as an issue or Open Question.
3. With approval, rewrite only the index's Current Version pointer (the release tag, the documentation links and the capability summary, as in the index template), and add Lock Log entries.
4. Check every answered Open Question in the decision log has its resolution note, and append any that is missing. Start the next version file from the issues the developer promotes, recording the scope as a decision and blocking questions as Open Questions.

### Several Releases Behind

When the index names an older tag and version files were never frozen at their release:

1. List every version and patch from the tags and the registry, naming any tag that was never published.
2. Check each unticked verification item against the code at the release tag (verified, partly, not found or contradicted, with the test and file). Tick only verified items, with the evidence.
3. With the developer's instruction (freezing is a state change), freeze each missed version file: add a release-outcome paragraph to its Release Sequence (tag, commit, patches, steps not done), add the frozen banner, then move it to `archive/` as step 1 does. Then update the index, with a Lock Log entry per state change.
4. Restore damaged append-only entries from version history, never by retyping.

## Small Follow-On Releases

In the single-file layout, when the developer chooses to defer a full reconciliation, a small release on top of a specified version gets its own delta section ("Next Version: X (revision on Y)"), merged into Current Version at the next full reconciliation. Until then Current Version lags the shipped product; say so at the top of the delta section. Its banner is ✏️ open until that release ships; then, on the developer's instruction, it is 🔒 locked like Current Version (a Lock Log entry). In the split layout, a follow-on release gets its own version file and the usual reconciliation. Never add scope to a released section.

## Splitting the Next Version

When the developer asks for two next versions (a minor with a named feature and non-breaking changes, then a major): record the request as a decision; state a working definition of _breaking_ (removed route or tool, changed response for a request that worked, stricter validation, changed default, changed auth); split the scope into the two sections, with a "why it breaks" column for the major; and add Open Questions, each with a recommendation, for version numbers and borderline items.

## Closing Shipped Issues

When the developer asks: first list the state of every issue the old Next Version scoped. Issues already closed by a PR need nothing. For each still-open issue, find the evidence (a changelog line, or the commit, the release tag containing it and the code). Close fully shipped issues with a comment naming the release. Leave partly shipped issues open, with a comment saying what shipped and what remains.
