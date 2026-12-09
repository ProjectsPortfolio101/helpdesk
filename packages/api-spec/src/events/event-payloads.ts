// STUB for ARCH-02a run 1. The architect replaces this file in run 2 with the ticket_event payload
// and free_text schemas, one thin schema per outbox event (PRD section 15 Events) and the ADR 0007
// audit action list. It exists now only so `@helpdesk/api-spec/events` resolves and the package
// type-checks; `events/event-payloads.test.ts` is expected to fail until run 2.
import { z } from 'zod';

/** Every event payload schema, keyed by name. Empty until run 2. */
export const eventPayloadSchemas: Record<string, z.ZodType> = {};

/** The `ticket_event.free_text` schema. Placeholder until run 2. */
export const freeTextSchema: z.ZodType = z.strictObject({});

/** The ADR 0007 audit actions with the keys each may keep. Empty until run 2. */
export const auditActions: Record<
  string,
  { area: string; before: readonly string[]; after: readonly string[]; details: readonly string[] }
> = {};
