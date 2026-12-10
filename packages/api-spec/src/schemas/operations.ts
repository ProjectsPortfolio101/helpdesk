// The list of every operation in the contract. ARCH-02a, ADR 0008 section 2.
// The generator and `registerContract` read only this list: an operation not added here does not
// exist. backend-dev adds one line per new resource file (ADR 0008 section 9, step 5).
import { automationOperations } from './automations.schema.ts';
import { aiOperations } from './ai.schema.ts';
import { allowBlockRuleOperations } from './allow-block-rules.schema.ts';
import { attachmentOperations } from './attachments.schema.ts';
import { auditEventOperations } from './audit-events.schema.ts';
import { authOperations } from './auth.schema.ts';
import { chatOperations } from './chat.schema.ts';
import { commentOperations } from './comments.schema.ts';
import { exportOperations } from './exports.schema.ts';
import { groupOperations } from './groups.schema.ts';
import { healthOperations } from './health.schema.ts';
import { helpCenterArticleOperations } from './help-center-articles.schema.ts';
import { helpCenterOperations } from './help-center.schema.ts';
import { identityOperations } from './identities.schema.ts';
import { macroOperations } from './macros.schema.ts';
import { inboundOperations } from './inbound.schema.ts';
import { organizationOperations } from './organizations.schema.ts';
import { searchOperations } from './search.schema.ts';
import { slaOperations } from './sla.schema.ts';
import { sessionOperations } from './sessions.schema.ts';
import { suspendedEmailOperations } from './suspended-emails.schema.ts';
import { tenantOperations } from './tenant.schema.ts';
import { ticketEventOperations } from './ticket-events.schema.ts';
import { viewOperations } from './views.schema.ts';
import { webFormOperations } from './web-form.schema.ts';
import { widgetOperations } from './widget.schema.ts';
import { ticketFieldOperations } from './ticket-fields.schema.ts';
import { ticketOperations } from './tickets.schema.ts';
import { triggerOperations } from './triggers.schema.ts';
import { userOperations } from './users.schema.ts';
import { webhookOperations } from './webhooks.schema.ts';

/** Every operation, grouped by resource. Order does not matter: the output is sorted. */
export const operations = [
  ...healthOperations,
  ...authOperations,
  ...ticketOperations,
  ...ticketEventOperations,
  ...commentOperations,
  ...attachmentOperations,
  ...searchOperations,
  ...userOperations,
  ...identityOperations,
  ...sessionOperations,
  ...organizationOperations,
  ...groupOperations,
  ...ticketFieldOperations,
  ...viewOperations,
  ...macroOperations,
  ...triggerOperations,
  ...automationOperations,
  ...slaOperations,
  ...widgetOperations,
  ...chatOperations,
  ...webFormOperations,
  ...helpCenterOperations,
  ...helpCenterArticleOperations,
  ...aiOperations,
  ...webhookOperations,
  ...suspendedEmailOperations,
  ...auditEventOperations,
  ...allowBlockRuleOperations,
  ...tenantOperations,
  ...exportOperations,
  ...inboundOperations,
] as const;

/** Any one operation of the contract. */
export type ContractOperation = (typeof operations)[number];

/** Every operationId in the contract. */
export type OperationId = ContractOperation['operationId'];
