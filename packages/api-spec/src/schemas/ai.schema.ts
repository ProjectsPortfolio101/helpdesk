// AI assist on a ticket: the streamed reply draft, the summary and the triage suggestions (PRD
// section 15, AI-02b, AI-03, AI-04). ARCH-02a, ADR 0008 (the stream: section 12).
// Every operation needs `ai.use` and is staff only. AI never changes a ticket by itself (AI-04):
// a draft goes into the composer and an agent sends it; a summary is only returned.
// Errors every AI operation shares (AI-01): 403 when AI is off for the workspace or the platform
// kill switch is on; 404 for a ticket outside the caller's scope, before any provider call; 429
// with type `ai_limit_reached` when the monthly token limit is used up (a plain rate limit is
// 429 `rate_limited`, so the app can tell them apart); 503 when the provider fails or takes
// longer than 20 seconds.
import { z } from 'zod';
import { Problem } from '../problems/problem.ts';
import { Timestamp, unsafeHeaders, Uuid } from './conventions.ts';
import { Locale } from './help-center.schema.ts';
import { defineOperation } from './operation.ts';
import { named } from './registry.ts';
import { TicketPriority, ticketParams } from './tickets.schema.ts';

// ---------------------------------------------------------------------------------------------
// The draft stream (AI-02b). Order of events, always: one `started`; then any number of `delta`;
// then exactly one `done` or one `error`; then the server closes the connection.
// ---------------------------------------------------------------------------------------------

/** A help article the draft was built from (AI-02a: at most 5, scored at or above 0.35). */
export const AiDraftSource = named(
  'AiDraftSource',
  z.object({
    article_id: Uuid,
    locale: Locale,
    title: z.string().describe('The article title, shown as the source link'),
  }),
  'A help centre article an AI draft used.',
);

/** First event: the draft exists and these are its sources. Sent before the model writes. */
const AiDraftStarted = z.object({
  type: z.literal('started'),
  draft_id: Uuid.describe('Send it back as comment.ai_draft_id when the reply is sent'),
  sources: z.array(AiDraftSource).max(5).describe('Empty when no article scored high enough'),
});

/** The next piece of draft text. Append it to what came before. */
const AiDraftDelta = z.object({
  type: z.literal('delta'),
  text: z
    .string()
    .describe('Real values already restored (AI-01b); a placeholder is never split across events'),
});

/** Last event of a draft that finished. Announce "AI draft ready" once, now. */
const AiDraftDone = z.object({ type: z.literal('done'), draft_id: Uuid });

/**
 * Last event of a draft that failed after the stream began (the provider failed or timed out).
 * Drop the text received so far: the composer stays as it was (AI-02b "Draft cannot be made").
 */
const AiDraftError = z.object({
  type: z.literal('error'),
  problem: Problem.describe('The same problem a JSON error answer would carry, for example 503'),
});

/** One event of the draft stream; branch on `type`. */
export const AiDraftEvent = named(
  'AiDraftEvent',
  z.discriminatedUnion('type', [AiDraftStarted, AiDraftDelta, AiDraftDone, AiDraftError]),
  'One Server-Sent Event of an AI draft: started, delta, done or error.',
);

/** A triage sentiment (AI-04, RUL condition "AI sentiment is"). */
export const AiSentiment = z.enum(['negative', 'neutral', 'positive']);

/** A summary of a long ticket: at most 5 bullets (AI-03). The text is AI output: label it AI. */
export const AiSummary = named(
  'AiSummary',
  z.object({
    bullets: z
      .array(z.string().max(500))
      .max(5)
      .describe('The issue, what was tried, the current state and the next step'),
    generated_at: Timestamp,
  }),
  'An AI summary of a ticket. Not saved anywhere.',
);

/** One summary. */
export const AiSummaryResponse = named(
  'AiSummaryResponse',
  z.object({ summary: AiSummary }),
  'The AI summary of one ticket.',
);

/** The triage suggestions stored on a ticket (AI-04). Each part may be missing. */
export const AiSuggestions = named(
  'AiSuggestions',
  z.object({
    ticket_id: Uuid,
    intent: z
      .string()
      .max(100)
      .nullable()
      .describe("One of the workspace's intents, for example refund_request"),
    sentiment: AiSentiment.nullable(),
    priority: TicketPriority.nullable(),
    generated_at: Timestamp.nullable().describe('Null when no suggestions exist for the ticket'),
  }),
  'The AI triage suggestions of a ticket.',
);

/** One set of suggestions. */
export const AiSuggestionsResponse = named(
  'AiSuggestionsResponse',
  z.object({ suggestions: AiSuggestions }),
  'The AI triage suggestions of one ticket.',
);

export const streamTicketAiDraft = defineOperation({
  operationId: 'streamTicketAiDraft',
  method: 'POST',
  path: '/tickets/{id}/ai/draft',
  tag: 'AI',
  summary: 'Stream an AI draft of the next reply',
  description:
    'Answers 200 with Server-Sent Events: `started` (the draft ID and source articles), `delta` ' +
    '(text to append), then `done` or `error`. The prompt holds the last 20 public messages, the ' +
    'requester name and language and the top 5 articles; internal notes are never sent (AI-02a). ' +
    'Nothing is saved and the ticket is unchanged: the agent edits the text and sends it as a ' +
    'normal comment with `ai_draft_id`. A failure before the first byte is a JSON problem (403 ' +
    'AI is off, 404, 429 ai_limit_reached, 503 provider failed); a failure after it is the ' +
    '`error` event. Closing the connection cancels the provider call; tokens already used still ' +
    'count. Idempotency-Key is accepted and ignored: a stream is never stored or replayed.',
  access: { kind: 'session', capability: 'ai.use' },
  params: ticketParams,
  headers: unsafeHeaders,
  responses: {
    200: {
      description: 'The draft, as a stream of events',
      schema: AiDraftEvent,
      mediaType: 'text/event-stream',
    },
  },
  errors: [503],
});

export const summarizeTicket = defineOperation({
  operationId: 'summarizeTicket',
  method: 'POST',
  path: '/tickets/{id}/ai/summary',
  tag: 'AI',
  summary: 'Summarise a ticket with AI',
  description:
    'Needs at least 4 messages, otherwise 422 "Needs at least 4 messages" and no provider call ' +
    'is made. A ticket outside the caller scope is a 404 before any provider call (AI-03). ' +
    'When the provider fails the answer is 503; when the monthly limit is used up it is 429 with ' +
    'type ai_limit_reached (AI-01). Nothing is saved.',
  access: { kind: 'session', capability: 'ai.use' },
  params: ticketParams,
  headers: unsafeHeaders,
  responses: { 200: { description: 'The summary', schema: AiSummaryResponse } },
  errors: [422, 503],
});

export const getTicketAiSuggestions = defineOperation({
  operationId: 'getTicketAiSuggestions',
  method: 'GET',
  path: '/tickets/{id}/ai/suggestions',
  tag: 'AI',
  summary: 'Get the AI triage suggestions of a ticket',
  description:
    'Stored when the ticket was created (AI-04). All three parts are null when AI is off or ' +
    'the provider failed then.',
  access: { kind: 'session', capability: 'ai.use' },
  params: ticketParams,
  responses: { 200: { description: 'The suggestions', schema: AiSuggestionsResponse } },
});

/** Every AI operation, in the order of PRD section 15. */
export const aiOperations = [streamTicketAiDraft, summarizeTicket, getTicketAiSuggestions] as const;
