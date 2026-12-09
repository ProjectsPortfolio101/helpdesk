# Template: worker queue and job

**Copy to:** `apps/worker/src/queues/<queue>.queue.ts` and `apps/worker/src/jobs/<area>/<name>.job.ts`
**Test:** `<name>.job.integration.test.ts` beside the job (Testcontainers Postgres + Valkey, fake clock).
**Rules:** BullMQ 6 (no `repeat`, no `debounce`: use Job Schedulers and deduplication). Jobs are fed by
the outbox relay or a scheduler, never enqueued from a request. A job parses its payload, runs **one**
use case from `@helpdesk/services`, and is safe to run twice (idempotent by job ID or a natural key).
Never log payload bodies.

```ts
// Queue definition for outbound webhook delivery. Story: INT-01.
import { Queue } from 'bullmq';
import { z } from 'zod';
import { valkeyConnection } from './connection';

/** Queue name; also the key prefix in Valkey. Changing it orphans queued jobs. */
export const WEBHOOK_DELIVERY_QUEUE = 'webhook-delivery';

/** Payload contract between the outbox relay (producer) and the delivery job (consumer). */
export const WebhookDeliveryPayload = z.object({
  tenantId: z.uuid(),
  webhookId: z.uuid(),
  eventId: z.uuid(),
});
export type WebhookDeliveryPayload = z.infer<typeof WebhookDeliveryPayload>;

/** Producer handle used by the outbox relay only. */
export const webhookDeliveryQueue = new Queue<WebhookDeliveryPayload>(WEBHOOK_DELIVERY_QUEUE, {
  connection: valkeyConnection,
  defaultJobOptions: { attempts: 8, backoff: { type: 'exponential', delay: 30_000 }, removeOnComplete: 1000 },
});
```

```ts
// Job: deliver one webhook event with an HMAC signature, recording the attempt. Story: INT-01.
import type { Job } from 'bullmq';
import { deliverWebhook } from '@helpdesk/services/webhooks/deliver-webhook';
import { WebhookDeliveryPayload } from '#src/queues/webhook-delivery.queue';

/**
 * Processor for the webhook-delivery queue. Registered in `src/main.ts`.
 * Idempotent: the use case skips an (eventId, webhookId) pair that already succeeded, so a retry
 * after a crash never double-delivers a 2xx event.
 * @throws to let BullMQ retry with backoff; the use case disables the webhook after the PRD's failure limit.
 */
export async function webhookDeliveryJob(job: Job<unknown>): Promise<void> {
  const payload = WebhookDeliveryPayload.parse(job.data); // reject malformed jobs loudly
  await deliverWebhook({ ...payload, attempt: job.attemptsMade + 1 });
}
```

Scheduled work (SLA ticks, automations, retention) registers in `apps/worker/src/schedulers/` with
`queue.upsertJobScheduler(id, { every | pattern }, template)`, so restarts never create duplicates.
