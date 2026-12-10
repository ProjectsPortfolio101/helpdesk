// Widget bootstrap: how the chat widget gets, renews and resumes its visitor credentials
// (CHT-01, CHT-03; the story's named public list: "widget bootstrap"). ARCH-02a, ADR 0008
// section 14. PRD section 15 lists no path, so it is set here. Public and on the named public
// list with protection `widget_key_and_rate_limit`: it cannot be protected by the visitor token,
// because it is what issues that token (ADR 0008 question 5).
//
// Two values, because the PRD names two (section 15: "a short-lived visitor JWT, refreshed with
// the visitor token"):
// - `visitor_token`: what the widget keeps, in localStorage only (CHT-01). It is sent to this one
//   operation and nowhere else, and every answer replaces it (CHT-03 "rotated on resume").
// - `visitor_jwt`: the bearer token for the widget chat operations and the socket handshake.
// The PRD gives two lifetimes for the JWT (15 minutes in section 15, 24 hours in CHT-03); that is
// ADR 0008 question 16. The contract fixes neither: the widget obeys the two `*_expires_at`
// values, so either answer is a server setting, not a change to this file or to the widget.
import { z } from 'zod';
import { ChatSession, VisitorCredentials } from './chat.schema.ts';
import { unsafeHeaders } from './conventions.ts';
import { defineOperation } from './operation.ts';
import { named } from './registry.ts';

/** `POST /widget/sessions`. */
export const BootstrapWidgetRequest = named(
  'BootstrapWidgetRequest',
  z.strictObject({
    widget_key: z
      .string()
      .min(1)
      .max(128)
      .describe('The public widget key from the install snippet (CHT-01). Not a secret'),
    page_origin: z
      .string()
      .max(300)
      .regex(/^https?:\/\/[^/\s]+$/)
      .describe(
        'Origin of the page that embeds the widget, read by the widget iframe from ' +
          'location.ancestorOrigins or document.referrer, for example https://shop.example.com',
      ),
    visitor_token: z
      .string()
      .min(1)
      .max(4096)
      .optional()
      .describe('The visitor_token from localStorage, to resume; leave out on a first visit'),
  }),
  'Starts or resumes a widget session.',
);

/** Fresh credentials, and the chat they belong to when there is one. */
export const WidgetSessionResponse = named(
  'WidgetSessionResponse',
  z.object({
    credentials: VisitorCredentials,
    chat_session: ChatSession.nullable().describe(
      'The chat the presented token was bound to, in any state; null on a first visit or when ' +
        'the token was missing, expired, altered or from another workspace. Resume it only ' +
        'when its state is queued or active',
    ),
  }),
  'The visitor credentials of a widget session and its chat, if any.',
);

export const bootstrapWidget = defineOperation({
  operationId: 'bootstrapWidget',
  method: 'POST',
  path: '/widget/sessions',
  tag: 'Chat',
  summary: 'Start, renew or resume a widget session',
  description:
    'Called by the widget iframe (never by the loader script on the host page, so the token ' +
    'stays out of reach of the host page) when it loads, and again before visitor_jwt_expires_at. ' +
    'Checks, in order: rate limits per IP address and per workspace (429); widget_key is the ' +
    'current key of the workspace on this host, the chat channel is on and page_origin is on ' +
    'the allowed-domain list (otherwise 403, with no hint which check failed, CHT-01). ' +
    'A visitor_token that is missing, older than its lifetime, altered or issued by another ' +
    'workspace is not an error: the answer is 200 with fresh credentials and chat_session null, ' +
    'so a new chat starts and no old transcript is shown (CHT-03). A valid one is rotated: the ' +
    'answer carries a new visitor_token and the presented one is refused from then on. ' +
    'Never reads the session cookie and sets no cookie. Without a chat it writes nothing to the ' +
    'database. The widget secret (IAM-08 signed identity) is never sent by a browser and plays ' +
    'no part here. CHT-01 adds the public widget settings (colour, greeting, pre-chat form) to ' +
    'this answer; that is an additive change.',
  access: { kind: 'public' },
  headers: unsafeHeaders,
  body: BootstrapWidgetRequest,
  responses: { 200: { description: 'The credentials', schema: WidgetSessionResponse } },
  errors: [403],
});

/** Every Widget operation. */
export const widgetOperations = [bootstrapWidget] as const;
