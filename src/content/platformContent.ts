/**
 * `platformContent`: Markdown parts true for every Jeeves component (the
 * platform content layer), inlined at build. Browser-safe; no I/O.
 *
 * @remarks
 * One `.md` per part under the package's `content/platform/`, also shipped
 * as files and named in `package.json` `jeeves.content` so a long-running
 * delivery can read a newer global copy at run time (spec 5.6, Q11). A
 * part's name is API (adding is minor; renaming or removing is breaking);
 * its text is content and may change in any release.
 *
 * @module
 */

import destructiveConfirmation from '../../content/platform/destructive-confirmation.md';

/** Name of a platform content part. */
export type PlatformContentName = 'destructiveConfirmation';

/**
 * The platform content parts, by name. Each is Markdown ending in one
 * newline, written for the assistant.
 *
 * - `destructiveConfirmation`: a destructive call without the user's
 *   confirmation is refused (`*_CONFIRMATION_REQUIRED`, HTTP 428); ask the
 *   user, then repeat the call with the confirmation; preview only with
 *   `dryRun: true`.
 */
export const platformContent: Readonly<Record<PlatformContentName, string>> =
  Object.freeze({ destructiveConfirmation });
