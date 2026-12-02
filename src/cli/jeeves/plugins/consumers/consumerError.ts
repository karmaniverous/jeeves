/**
 * The error `jeeves install` and `jeeves update` throw when a consumer's
 * slice can't be written safely (malformed declaration, invalid slice, a
 * secret mismatch, an undeclared manifest field). Its message never contains
 * a secret.
 *
 * @module
 */

/** A consumer config problem; the command fails with this message. */
export class ConsumerConfigError extends Error {
  /** @param message - Message (never contains a secret). */
  constructor(message: string) {
    super(message);
    this.name = 'ConsumerConfigError';
  }
}
