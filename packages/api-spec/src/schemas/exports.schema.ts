// CSV exports built in the background: tickets of a view or search, or the audit log (PRD section
// 15, RPT-02, PRV-04). ARCH-02a, ADR 0008. An export is a job: the request returns 202 with the
// export record, a worker builds the file, the requester is emailed, and the file is downloadable
// by the requester only, for 24 hours (RPT-02). The file is stored in object storage and handed out
// as a short-lived presigned link, like attachments (ADR 0004). The person export of PRV-01 is
// `POST /users/{id}/export`, not here. Cells that start with a spreadsheet formula character are
// escaped by the worker (RPT-02, PRV-04).
import { z } from 'zod';
import { Timestamp, unsafeHeaders, Uuid } from './conventions.ts';
import { AuditActionName, AuditAreaFilter } from './audit-events.schema.ts';
import { defineOperation } from './operation.ts';
import { named } from './registry.ts';

/** An export in a path. */
export const exportParams = z.object({ id: Uuid });

/** What an export contains. */
export const ExportKind = z.enum(['tickets_csv', 'audit_events_csv']);

/** Where an export is: `expired` after 24 hours, when the file is gone. */
export const ExportState = z.enum(['queued', 'running', 'ready', 'failed', 'expired']);

/** One export job. */
export const Export = named(
  'Export',
  z.object({
    id: Uuid,
    kind: ExportKind,
    state: ExportState,
    requested_by_id: Uuid,
    created_at: Timestamp,
    ready_at: Timestamp.nullable(),
    expires_at: Timestamp.nullable().describe('24 hours after it is ready'),
  }),
  'A CSV export built in the background.',
);

/**
 * `POST /exports`. For `tickets_csv` send `view_id` or `query` (search operators), not both. For
 * `audit_events_csv` send the same filters as `GET /audit_events`; `view_id` and `query` are not
 * allowed. A combination that does not fit the kind is a 422.
 */
export const CreateExportRequest = named(
  'CreateExportRequest',
  z.strictObject({
    kind: ExportKind,
    view_id: Uuid.optional().describe('tickets_csv: export the tickets of this view'),
    query: z.string().max(500).optional().describe('tickets_csv: search operators'),
    area: AuditAreaFilter.optional(),
    action: AuditActionName.optional(),
    actor_id: Uuid.optional(),
    created_after: Timestamp.optional(),
    created_before: Timestamp.optional(),
  }),
  'Starts a CSV export.',
);

/** One export. */
export const ExportResponse = named(
  'ExportResponse',
  z.object({ export: Export }),
  'One export job.',
);

/** A short-lived link to the finished file. Never log or store it. */
export const ExportDownload = named(
  'ExportDownload',
  z.object({
    url: z.string().max(4096).describe('Presigned download URL'),
    expires_at: Timestamp,
  }),
  'A presigned link to the finished CSV.',
);

/** One download link. */
export const ExportDownloadResponse = named(
  'ExportDownloadResponse',
  z.object({ download: ExportDownload }),
  'A presigned link to an export.',
);

export const createExport = defineOperation({
  operationId: 'createExport',
  method: 'POST',
  path: '/exports',
  tag: 'Exports',
  summary: 'Start a CSV export',
  description:
    'Needs ticket.export_csv; an audit_events_csv export also needs audit.view, checked by the ' +
    'use case, and writes an audit event (export.requested). Rows come from the caller ' +
    'workspace only.',
  access: { kind: 'session', capability: 'ticket.export_csv' },
  headers: unsafeHeaders,
  body: CreateExportRequest,
  responses: { 202: { description: 'The export is queued', schema: ExportResponse } },
  errors: [409, 422],
});

export const getExport = defineOperation({
  operationId: 'getExport',
  method: 'GET',
  path: '/exports/{id}',
  tag: 'Exports',
  summary: 'Get the state of an export',
  description: 'Only the person who requested it; anyone else gets 404 (RPT-02).',
  access: { kind: 'session', capability: 'ticket.export_csv' },
  params: exportParams,
  responses: { 200: { description: 'The export', schema: ExportResponse } },
});

export const downloadExport = defineOperation({
  operationId: 'downloadExport',
  method: 'GET',
  path: '/exports/{id}/download',
  tag: 'Exports',
  summary: 'Get a download link for a finished export',
  description:
    'Only the person who requested it, within 24 hours of it being ready; otherwise 404 ' +
    '(RPT-02). An export that is not ready is a 409.',
  access: { kind: 'session', capability: 'ticket.export_csv' },
  params: exportParams,
  responses: { 200: { description: 'The download link', schema: ExportDownloadResponse } },
  errors: [409],
});

/** Every Exports operation. */
export const exportOperations = [createExport, getExport, downloadExport] as const;
