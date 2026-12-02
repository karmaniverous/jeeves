/**
 * The consumer area of a parent component's config: `consumers`, a record of
 * `consumerId` (the consumer plugin's OpenClaw plugin id) to that consumer's
 * slice. Pure Zod schema; no I/O.
 *
 * @remarks
 * A parent adds `consumers: consumersSchema.optional()` to its config schema
 * once (spec 5.8, Decision 107). `jeeves install` and `jeeves update` write
 * each slice from the consumer's `jeeves.consumerConfig` declaration; the
 * parent stores slices without interpreting them, except for kinds it has
 * opted into. A slice may carry the reserved key `$secrets` (the names of its
 * secret fields, written by the installer), which `redactConfig` and the
 * config handlers use to redact those fields; the schema keeps it, and every
 * other key, in the parsed slice.
 *
 * @module
 */

import { z } from 'zod';

/** One consumer's slice: any fields, plus the reserved `$secrets` list. */
const consumerSliceSchema = z.looseObject({
  /** Names of the slice's secret fields (written by the installer). */
  $secrets: z.array(z.string()).optional(),
});

/**
 * Schema of a parent's `consumers` area: `consumerId` to slice. Add it to a
 * parent config schema as `consumers: consumersSchema.optional()`.
 */
export const consumersSchema = z.record(z.string().min(1), consumerSliceSchema);

/** A parent's `consumers` area: `consumerId` to slice. */
export type ConsumerConfigs = z.infer<typeof consumersSchema>;
