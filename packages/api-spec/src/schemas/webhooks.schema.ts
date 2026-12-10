// Webhooks: signed event delivery to a tenant's own systems (PRD section 15, INT-01a, INT-01b).
// ARCH-02a, ADR 0008 section 10. Fields follow `webhook` and `webhook_delivery` (PRD section 14).
// For admins only (`integrations.manage`). The signing secret is shown once, in the create
// response, and is never returned again: no operation reads it (INT-01a). The URL must be HTTPS
// and must not resolve to a private address (SSRF, SEC-07); that check needs DNS, so the use case
// makes it and answers 422. Extra request headers are stored encrypted and only their names are
// ever returned, because values are often API keys.
import { z } from 'zod';
import { WebhookEventType } from '../events/event-payloads.ts';
import { listQuery, listResponse, Timestamp, unsafeHeaders, Uuid } from './conventions.ts';
import { defineOperation } from './operation.ts';
import { named } from './registry.ts';

/** A webhook in a path. */
export const webhookParams = z.object({ id: Uuid });

/** A webhook and one of its deliveries in a path. */
export const webhookDeliveryParams = z.object({ id: Uuid, delivery_id: Uuid });

/** The address events are POSTed to: HTTPS only. */
const WebhookUrl = z
  .string()
  .max(2048)
  .regex(/^https:\/\/[^\s]+$/)
  .describe('An https:// address; private and loopback addresses are refused');

/** The event types a webhook subscribes to. `chat.message_created` is not offered (ADR 0008). */
const WebhookEvents = z.array(WebhookEventType).min(1).max(30);

/**
 * Header names the delivery job sets itself or that change how HTTP carries the request. A
 * tenant cannot replace the signature or the event ID, or smuggle a second request (SEC-07).
 */
const RESERVED_WEBHOOK_HEADER =
  /^(host|content-length|content-type|transfer-encoding|connection|keep-alive|upgrade|te|trailer|expect|user-agent|proxy-.*|x-helpdesk-.*|forwarded|x-forwarded-.*|x-real-ip|content-encoding|traceparent|tracestate|baggage)$/i;

/** One extra header sent with every delivery, for example an API key of the receiver. */
export const WebhookHeader = named(
  'WebhookHeader',
  z.strictObject({
    name: z
      .string()
      .min(1)
      .max(100)
      .regex(/^[A-Za-z0-9-]+$/)
      .refine((name) => !RESERVED_WEBHOOK_HEADER.test(name), {
        message: 'This header is set by the sender and cannot be replaced',
      }),
    // Printable ASCII, space and tab only: a CR, LF, NUL or DEL would inject a header or crash delivery.
    value: z
      .string()
      .min(1)
      .max(1000)
      .regex(/^[\x20-\x7E\t]+$/),
  }),
  'An extra HTTP header sent with each delivery.',
);

/** A webhook as the API returns it. Never carries the secret or header values. */
export const Webhook = named(
  'Webhook',
  z.object({
    id: Uuid,
    url: z.string(),
    events: WebhookEvents,
    active: z.boolean(),
    header_names: z
      .array(z.string())
      .describe('Names of the extra headers; values are never shown'),
    failure_count: z
      .number()
      .int()
      .min(0)
      .describe('Consecutive failed deliveries; at 50 the webhook is disabled'),
    created_at: Timestamp,
    updated_at: Timestamp,
  }),
  'A webhook subscription.',
);

/** Refuses two headers with the same name, compared case-insensitively (HTTP names are). */
const uniqueHeaderNames = (headers: ReadonlyArray<{ name: string }> | undefined): boolean =>
  headers === undefined ||
  new Set(headers.map((header) => header.name.toLowerCase())).size === headers.length;
const UNIQUE_HEADER_NAMES = { message: 'Header names must be unique', path: ['headers'] };

/** `POST /webhooks`. */
export const CreateWebhookRequest = named(
  'CreateWebhookRequest',
  z
    .strictObject({
      url: WebhookUrl,
      events: WebhookEvents,
      active: z.boolean().optional(),
      headers: z.array(WebhookHeader).max(10).optional(),
    })
    .refine((body) => uniqueHeaderNames(body.headers), UNIQUE_HEADER_NAMES),
  'Creates a webhook.',
);

/** `PATCH /webhooks/{id}`. `headers` replaces the whole list. */
export const UpdateWebhookRequest = named(
  'UpdateWebhookRequest',
  z
    .strictObject({
      url: WebhookUrl.optional(),
      events: WebhookEvents.optional(),
      active: z.boolean().optional().describe('True also resets failure_count'),
      headers: z.array(WebhookHeader).max(10).optional(),
    })
    .refine((body) => Object.keys(body).length > 0, { message: 'Change at least one field' })
    .refine((body) => uniqueHeaderNames(body.headers), UNIQUE_HEADER_NAMES),
  'Changes a webhook.',
);

/** One webhook. */
export const WebhookResponse = named(
  'WebhookResponse',
  z.object({ webhook: Webhook }),
  'One webhook.',
);

/** The create response: the webhook and its signing secret, shown this once. */
export const CreateWebhookResponse = named(
  'CreateWebhookResponse',
  z.object({
    webhook: Webhook,
    signing_secret: z
      .string()
      .max(256)
      .describe('Used to verify X-Helpdesk-Signature. Shown once: copy it now'),
  }),
  'A new webhook and its signing secret.',
);

/** A page of webhooks. */
export const WebhookListResponse = named(
  'WebhookListResponse',
  listResponse('webhooks', Webhook),
  'A page of webhooks.',
);

/** One delivery attempt of one event (`webhook_delivery`), kept 14 days. */
export const WebhookDelivery = named(
  'WebhookDelivery',
  z.object({
    id: Uuid,
    webhook_id: Uuid,
    event_id: Uuid.describe('The outbox event ID, also sent as X-Helpdesk-Event-Id'),
    attempt: z.number().int().min(1),
    status_code: z.number().int().min(100).max(599).nullable().describe('Null on a timeout'),
    latency_ms: z.number().int().min(0).nullable(),
    response_snippet: z.string().max(2048).nullable().describe('The first 2 KB of the response'),
    next_attempt_at: Timestamp.nullable().describe('Null when no retry is planned'),
    created_at: Timestamp,
  }),
  'One attempt to deliver an event.',
);

/** A page of delivery attempts, newest first. */
export const WebhookDeliveryListResponse = named(
  'WebhookDeliveryListResponse',
  listResponse('deliveries', WebhookDelivery),
  'A page of delivery attempts from the last 14 days.',
);

export const listWebhooks = defineOperation({
  operationId: 'listWebhooks',
  method: 'GET',
  path: '/webhooks',
  tag: 'Webhooks',
  summary: 'List webhooks',
  access: { kind: 'session', capability: 'integrations.manage' },
  query: listQuery(null),
  responses: { 200: { description: 'A page of webhooks', schema: WebhookListResponse } },
});

export const createWebhook = defineOperation({
  operationId: 'createWebhook',
  method: 'POST',
  path: '/webhooks',
  tag: 'Webhooks',
  summary: 'Create a webhook',
  description:
    'Returns the signing secret once, with Cache-Control: no-store. An address that is not HTTPS or resolves to a private ' +
    'address is a 422 "This address isn\'t allowed" (INT-01a). Writes an audit event (webhook). ' +
    'Delivery re-resolves the address, connects only to the address it checked, refuses ' +
    'private addresses and never follows redirects (INT-01b enforces it).',
  access: { kind: 'session', capability: 'integrations.manage' },
  headers: unsafeHeaders,
  body: CreateWebhookRequest,
  responses: { 201: { description: 'The webhook and its secret', schema: CreateWebhookResponse } },
  errors: [409, 422],
});

export const updateWebhook = defineOperation({
  operationId: 'updateWebhook',
  method: 'PATCH',
  path: '/webhooks/{id}',
  tag: 'Webhooks',
  summary: 'Update a webhook',
  description:
    'The same address check as create, and the same delivery rules: the address is ' +
    're-resolved at delivery, only the checked address is used, private addresses are ' +
    'refused and redirects are never followed (INT-01b). Writes an audit event (webhook).',
  access: { kind: 'session', capability: 'integrations.manage' },
  params: webhookParams,
  headers: unsafeHeaders,
  body: UpdateWebhookRequest,
  responses: { 200: { description: 'The updated webhook', schema: WebhookResponse } },
  errors: [409, 422],
});

export const deleteWebhook = defineOperation({
  operationId: 'deleteWebhook',
  method: 'DELETE',
  path: '/webhooks/{id}',
  tag: 'Webhooks',
  summary: 'Delete a webhook',
  description: 'Writes an audit event (webhook).',
  access: { kind: 'session', capability: 'integrations.manage' },
  params: webhookParams,
  headers: unsafeHeaders,
  responses: { 204: { description: 'The webhook is deleted' } },
});

export const listWebhookDeliveries = defineOperation({
  operationId: 'listWebhookDeliveries',
  method: 'GET',
  path: '/webhooks/{id}/deliveries',
  tag: 'Webhooks',
  summary: 'List the delivery attempts of a webhook',
  description: 'Newest first; attempts older than 14 days are gone (INT-01b).',
  access: { kind: 'session', capability: 'integrations.manage' },
  params: webhookParams,
  query: listQuery(null),
  responses: { 200: { description: 'A page of attempts', schema: WebhookDeliveryListResponse } },
});

export const redeliverWebhookDelivery = defineOperation({
  operationId: 'redeliverWebhookDelivery',
  method: 'POST',
  path: '/webhooks/{id}/deliveries/{delivery_id}/redeliver',
  tag: 'Webhooks',
  summary: 'Deliver an event again',
  description:
    'Queues a new attempt with the same event ID, so the receiver can de-duplicate (INT-01b).',
  access: { kind: 'session', capability: 'integrations.manage' },
  params: webhookDeliveryParams,
  headers: unsafeHeaders,
  responses: { 202: { description: 'The new attempt is queued' } },
});

export const testWebhook = defineOperation({
  operationId: 'testWebhook',
  method: 'POST',
  path: '/webhooks/{id}/test',
  tag: 'Webhooks',
  summary: 'Send a test event',
  description:
    'Queues a sample event to the webhook; the result shows in its delivery list. It is signed ' +
    'like a real delivery.',
  access: { kind: 'session', capability: 'integrations.manage' },
  params: webhookParams,
  headers: unsafeHeaders,
  responses: { 202: { description: 'The test event is queued' } },
});

/** Every Webhooks operation, in the order of PRD section 15. */
export const webhookOperations = [
  listWebhooks,
  createWebhook,
  updateWebhook,
  deleteWebhook,
  listWebhookDeliveries,
  redeliverWebhookDelivery,
  testWebhook,
] as const;
