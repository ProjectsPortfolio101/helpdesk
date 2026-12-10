// Attachments: upload and download (PRD section 15, TKT-04, ADR 0004). ARCH-02a, ADR 0008.
// Files never pass through the API: it records the file, then hands out a presigned S3 URL that
// works for a few minutes (ADR 0004 rules 5 and 6). The client never sends or receives a storage key.
import { z } from 'zod';
import { Timestamp, unsafeHeaders, Uuid } from './conventions.ts';
import { defineOperation } from './operation.ts';
import { named } from './registry.ts';

/** `POST /uploads`: what the browser says it is about to upload. Checked again after the scan. */
export const CreateUploadRequest = named(
  'CreateUploadRequest',
  z.strictObject({
    filename: z.string().trim().min(1).max(255),
    content_type: z
      .string()
      .min(1)
      .max(255)
      .describe('Declared MIME type, checked by magic bytes later'),
    size: z
      .number()
      .int()
      .min(1)
      .describe('Declared size in bytes; over 20 MB is a 422 with code file_too_large'),
  }),
  'Declares a file before upload.',
);

/** The upload slot: reference `attachment_id` in a comment's `attachment_ids` once the file is sent. */
export const Upload = named(
  'Upload',
  z.object({
    attachment_id: Uuid.describe('The upload token: send it in attachment_ids of a comment'),
    upload_url: z
      .string()
      .max(4096)
      .describe('Presigned URL for this exact object; PUT the file to it'),
    expires_at: Timestamp.describe('When the upload URL stops working'),
  }),
  'A presigned upload URL and the attachment it belongs to.',
);

/** One upload slot. */
export const UploadResponse = named(
  'UploadResponse',
  z.object({ upload: Upload }),
  'The upload slot for one file.',
);

/** A short-lived download link (5 minutes, ADR 0004 rule 6). Never log or store it. */
export const AttachmentDownload = named(
  'AttachmentDownload',
  z.object({
    url: z.string().max(4096).describe('Presigned download URL'),
    expires_at: Timestamp,
  }),
  'A presigned download link for a clean attachment.',
);

/** One download link. */
export const AttachmentDownloadResponse = named(
  'AttachmentDownloadResponse',
  z.object({ download: AttachmentDownload }),
  'The download link for one attachment.',
);

export const createUpload = defineOperation({
  operationId: 'createUpload',
  method: 'POST',
  path: '/uploads',
  tag: 'Attachments',
  summary: 'Start a file upload',
  description:
    'Records the file as pending and returns a presigned upload URL. A declared size over 20 MB ' +
    'is a 422 naming `size` (code file_too_large); a type that is not allowed is a 422 naming ' +
    '`content_type` (code file_type_not_allowed) (TKT-04). 413 and 415 keep their HTTP meaning, ' +
    'the JSON body itself, and are not used for the file. The scan job checks the real content.',
  access: { kind: 'session', capability: 'ticket.comment.public' },
  headers: unsafeHeaders,
  body: CreateUploadRequest,
  responses: { 201: { description: 'The upload slot', schema: UploadResponse } },
  errors: [422],
});

export const downloadAttachment = defineOperation({
  operationId: 'downloadAttachment',
  method: 'GET',
  path: '/attachments/{id}/download',
  tag: 'Attachments',
  summary: 'Get a download link for an attachment',
  description:
    'Only for a file whose scan is clean and whose ticket the caller may read; any other attachment ' +
    'is 404 (IAM-06, TKT-04). A file that is still scanning is refused with 409.',
  access: { kind: 'session', capability: 'ticket.read' },
  params: z.object({ id: Uuid }),
  responses: {
    200: { description: 'A link valid for 5 minutes', schema: AttachmentDownloadResponse },
  },
  errors: [409],
});

/** Every Attachments operation. */
export const attachmentOperations = [createUpload, downloadAttachment] as const;
