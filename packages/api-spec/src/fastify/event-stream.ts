// Server-Sent Events for stream operations (ADR 0008 section 12). A stream operation's handler
// writes each event through `formatServerSentEvent`, so the events on the wire are checked by the
// same Zod schema the OpenAPI document and the client are generated from.
import type { z } from 'zod';

/** The response headers of a stream. `X-Accel-Buffering: no` stops proxies holding events back. */
export const SERVER_SENT_EVENT_HEADERS = {
  'content-type': 'text/event-stream; charset=utf-8',
  'cache-control': 'no-store',
  'x-accel-buffering': 'no',
} as const;

/** A keep-alive comment. Send one every 15 seconds while no event is due; clients ignore it. */
export const SERVER_SENT_EVENT_KEEP_ALIVE = ': keep-alive\n\n';

/**
 * The wire text of one event: `event: <type>`, one `data:` line with the event as JSON, and a
 * blank line. `schema` is the operation's named event union; an event that does not fit it throws
 * (a programming error, like a response body that does not fit its schema), and keys the schema
 * does not know are removed. JSON never contains a raw line break, so one `data:` line is enough.
 */
export function formatServerSentEvent<Schema extends z.ZodType<{ type: string }>>(
  schema: Schema,
  event: z.input<Schema>,
): string {
  const parsed = schema.parse(event);
  return `event: ${parsed.type}\ndata: ${JSON.stringify(parsed)}\n\n`;
}
