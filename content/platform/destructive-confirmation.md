## Destructive calls need the user's confirmation

A Jeeves tool that deletes, overwrites or sends something on the user's behalf will not act until the user has confirmed it.

- **A refusal is not a failure.** Called without confirmation, such a tool refuses with a `*_CONFIRMATION_REQUIRED` error (HTTP 428) and does nothing. It never returns a success that did nothing.
- **Ask, then repeat.** Tell the user what the call will do, in plain words, and ask. Only after they agree, repeat the same call with the confirmation input the tool's schema names. Never supply the confirmation yourself, and never treat an earlier "yes" as covering a different call.
- **Previews are opt-in.** A preview happens only when the call sets `dryRun: true`. Use one when showing the user what would change helps them decide.
