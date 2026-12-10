/**
 * Event payload schemas that prove the free-text walker works (ARCH-02a, #12): each `leaky*` schema
 * must be caught, `cleanPayload` must pass. Synthetic names only.
 */
import { z } from 'zod';

/** A payload with a free-text subject. */
export const leakySubject = z.strictObject({ ticket_id: z.uuid(), subject: z.string() });

/** A payload hiding a free-text string inside an array of objects (for example CC addresses). */
export const leakyNested = z.strictObject({
  changes: z.array(z.strictObject({ field: z.enum(['status']), to: z.string() })),
});

/** A payload that is not strict, so extra keys could carry text. */
export const leakyLoose = z.object({ ticket_id: z.uuid() });

/** A payload of IDs, enums, numbers, booleans and timestamps only. */
export const cleanPayload = z.strictObject({
  ticket_id: z.uuid(),
  status: z.enum(['open', 'solved']),
  ticket_event_seq: z.number().int(),
  public: z.boolean(),
  occurred_at: z.iso.datetime(),
});
