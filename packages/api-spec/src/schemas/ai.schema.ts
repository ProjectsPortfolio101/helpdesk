// AI assist on a ticket: summary and triage suggestions (PRD section 15, AI-03, AI-04).
// ARCH-02a, ADR 0008. NOT HERE: `POST /tickets/{id}/ai/draft` (AI-02b). The draft is a
// Server-Sent Events stream (`text/event-stream`), and the contract generator can describe only
// JSON responses (`src/generate/build-openapi-document.ts` writes `application/json` for every
// success). The operation is left out until the architect decides how the contract expresses a
// stream; it is reported in the ARCH-02a batch 2 return.
// Every operation needs `ai.use`. AI never changes a ticket by itself (AI-04): a summary is only
// returned, and an agent saves it as an internal note through the comments operation.
import { z } from 'zod';
import { Timestamp, unsafeHeaders, Uuid } from './conventions.ts';
import { defineOperation } from './operation.ts';
import { named } from './registry.ts';
import { TicketPriority, ticketParams } from './tickets.schema.ts';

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

export const summarizeTicket = defineOperation({
  operationId: 'summarizeTicket',
  method: 'POST',
  path: '/tickets/{id}/ai/summary',
  tag: 'AI',
  summary: 'Summarise a ticket with AI',
  description:
    'Needs at least 4 messages, otherwise 422 "Needs at least 4 messages" and no provider call ' +
    'is made. A ticket outside the caller scope is a 404 before any provider call (AI-03). ' +
    'When the provider fails the answer is 503; when the monthly budget is used up it is 429 ' +
    '(AI-01). Nothing is saved.',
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

/** Every AI operation that the contract can express today. */
export const aiOperations = [summarizeTicket, getTicketAiSuggestions] as const;
