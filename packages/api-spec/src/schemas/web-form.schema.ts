// The public web form: ask for help without signing in, and see suggested articles while typing
// (WEB-01, WEB-02; the story's named public list: "web form submit and its suggested answers").
// ARCH-02a, ADR 0008 section 13. PRD section 15 lists no path for either, so the paths are set
// here. Both operations are public and on the named public list:
// - submit is protected by the bot check (a Cloudflare Turnstile token, verified by the server)
//   and a limit of 10 submissions per IP address per minute (WEB-01);
// - suggestions are protected by a rate limit only: a bot-check token works once, so it cannot be
//   sent on every pause in typing.
// Submit never reads the session cookie. A signed-in customer's form posts to the signed-in
// ticket operation instead (ADR 0008 question 11 decides which one).
import { z } from 'zod';
import { CreateUploadRequest, Upload } from './attachments.schema.ts';
import { unsafeHeaders } from './conventions.ts';
import { HelpCenterSearchResult, Locale } from './help-center.schema.ts';
import { defineOperation } from './operation.ts';
import { named } from './registry.ts';
import { TicketCustomFieldInput } from './tickets.schema.ts';

/**
 * `POST /web_form/submissions` (WEB-01). Files are declared here and uploaded afterwards to the
 * presigned URLs in the answer, so there is no upload operation that works without a session.
 */
export const SubmitWebFormRequest = named(
  'SubmitWebFormRequest',
  z.strictObject({
    email: z.email().max(254),
    subject: z.string().trim().min(1).max(250),
    description: z
      .string()
      .trim()
      .min(1)
      .max(65_536)
      .describe('Plain text; becomes the first public comment'),
    custom_fields: z
      .array(TicketCustomFieldInput)
      .max(100)
      .optional()
      .describe('Only fields customers may fill in; any other field ID is refused'),
    attachments: z
      .array(CreateUploadRequest)
      .max(10)
      .optional()
      .describe('Files to attach: declared name, type and size of each'),
    bot_check_token: z
      .string()
      .min(1)
      .max(2048)
      .describe('The Cloudflare Turnstile token of this form view; it works once'),
  }),
  'A request for help from the public web form.',
);

/**
 * What the form gets back. It is the same whether a ticket was created or the request was held
 * for an admin (access mode Restricted, TEN-05), so the answer never tells a stranger whether an
 * email address belongs to a known customer. The ticket reference arrives by email only.
 */
export const WebFormSubmission = named(
  'WebFormSubmission',
  z.object({
    uploads: z
      .array(Upload)
      .max(10)
      .describe('One upload slot per declared attachment, in the same order'),
  }),
  'An accepted web form submission and where to send its files.',
);

/** One accepted submission. */
export const WebFormSubmissionResponse = named(
  'WebFormSubmissionResponse',
  z.object({ submission: WebFormSubmission }),
  'An accepted web form submission.',
);

/** `POST /web_form/suggestions` (WEB-02): what the visitor has typed so far. */
export const WebFormSuggestionsRequest = named(
  'WebFormSuggestionsRequest',
  z.strictObject({
    text: z.string().trim().min(1).max(2000).describe('The subject and description typed so far'),
    locale: Locale.optional().describe(
      'The portal language; else Accept-Language, else the workspace default (WEB-02)',
    ),
  }),
  'Text to find suggested articles for.',
);

/** Up to 3 published articles the caller may read. Empty when nothing matches well enough. */
export const WebFormSuggestionsResponse = named(
  'WebFormSuggestionsResponse',
  z.object({ suggestions: z.array(HelpCenterSearchResult).max(3) }),
  'Suggested help articles for a web form in progress.',
);

export const submitWebForm = defineOperation({
  operationId: 'submitWebForm',
  method: 'POST',
  path: '/web_form/submissions',
  tag: 'Web form',
  summary: 'Ask for help from the public web form',
  description:
    'No session. Order of checks: rate limit (10 per IP address per minute, 429); the bot check ' +
    '(a missing, wrong or already used token is a 422 naming bot_check_token); access mode ' +
    'Closed is a 403 for everyone (TEN-05); then the fields (a required customer field left ' +
    'out, a file over 20 MB or of a type that is not allowed is a 422 naming it, and nothing is ' +
    'created). Then 202: a ticket with channel web_form is created in this workspace, or in ' +
    'access mode Restricted the request is held with reason not_allowed; the answer is the same ' +
    'for both. The reference is sent to the email address. Each declared file gets an upload ' +
    'slot; a file that never arrives or fails the scan is dropped. Idempotency-Key is accepted ' +
    'and ignored (public operations store no answers); the single-use bot-check token is what ' +
    'stops a repeat.',
  access: { kind: 'public' },
  headers: unsafeHeaders,
  body: SubmitWebFormRequest,
  responses: {
    202: { description: 'The request is accepted', schema: WebFormSubmissionResponse },
  },
  errors: [403, 422],
});

export const suggestWebFormArticles = defineOperation({
  operationId: 'suggestWebFormArticles',
  method: 'POST',
  path: '/web_form/suggestions',
  tag: 'Web form',
  summary: 'Suggest help articles for what the visitor is typing',
  description:
    'A POST although it changes nothing: what a customer types about their problem must not ' +
    'end up in a URL or a log. No session is needed; a session, when sent, also brings ' +
    'articles of signed-in sections. Returns at most 3 published articles of this workspace ' +
    'that score above the KB-05 threshold, in the asked language, and an empty list for fewer ' +
    'than 3 words or no good match (WEB-02). Rate limited per IP address.',
  access: { kind: 'public', session: 'optional' },
  headers: unsafeHeaders,
  body: WebFormSuggestionsRequest,
  responses: { 200: { description: 'The suggestions', schema: WebFormSuggestionsResponse } },
});

/** Every Web form operation. */
export const webFormOperations = [submitWebForm, suggestWebFormArticles] as const;
