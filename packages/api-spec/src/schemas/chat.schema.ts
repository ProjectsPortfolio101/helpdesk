// Live chat over REST: start a chat, read and send messages, transfer, end, and agent presence
// (PRD section 15, section 16, CHT-02 to CHT-07). ARCH-02a, ADR 0008. Fields follow
// `chat_session` and `comment` (PRD section 14). Socket.IO is the fast path (ARCH-02b); this REST
// surface is the fallback and the source of truth. The widget calls start, list, send, upload and
// download with its visitor JWT (from `POST /widget/sessions`, widget.schema.ts); those five are
// on the named public list with protection `visitor_token`. Agents read and write chat messages
// as ticket comments (`/tickets/{id}/comments`, which carry `chat_seq`), so only transfer, end
// and presence are agent operations here.
// One credential per operation (ADR 0008 section 5): a widget operation never accepts a session
// and a session operation never accepts a visitor JWT. That is why the widget has its own upload
// and download operations under the chat instead of sharing `/uploads` and `/attachments`.
// Every visitor operation except start names the chat in its path, and a JWT bound to another
// chat is a 404 there (CHT-05a "A visitor cannot join another chat").
import { z } from 'zod';
import {
  AttachmentDownloadResponse,
  CreateUploadRequest,
  UploadResponse,
} from './attachments.schema.ts';
import {
  IdempotencyKey,
  listQuery,
  listResponse,
  Timestamp,
  unsafeHeaders,
  Uuid,
} from './conventions.ts';
import { defineOperation } from './operation.ts';
import { named } from './registry.ts';
import { Presence } from './users.schema.ts';

/** A chat session in a path. */
export const chatSessionParams = z.object({ id: Uuid });

/** Where a chat is in its life (`chat_session.state`). */
export const ChatState = z.enum(['queued', 'active', 'ended', 'visitor_left']);

/** A chat session. 1:1 with a chat ticket. */
export const ChatSession = named(
  'ChatSession',
  z.object({
    id: Uuid,
    ticket_id: Uuid,
    state: ChatState,
    queued_at: Timestamp,
    assigned_at: Timestamp.nullable(),
    ended_at: Timestamp.nullable(),
    last_seq: z.number().int().min(0).describe('The highest message sequence number so far'),
  }),
  'One live chat.',
);

/** Who wrote a chat message. */
export const ChatSender = z.enum(['visitor', 'agent', 'system']);

/**
 * One chat message as the visitor sees it: a public comment with a sequence number (PRD section
 * 16). Plain text only. There is no `public` field on purpose: this record is built from public
 * comments only, so an internal note cannot be sent to a visitor with a flag saying "hide me".
 */
export const ChatMessage = named(
  'ChatMessage',
  z.object({
    id: Uuid.describe('The comment ID'),
    seq: z.number().int().min(1).describe('Per-chat order; render and detect gaps by this'),
    sender: ChatSender,
    author_id: Uuid.nullable(),
    body: z.string().describe('Plain text, never HTML'),
    client_msg_id: z.string().nullable().describe('The sender client message ID, if it sent one'),
    attachment_ids: z.array(Uuid),
    created_at: Timestamp,
  }),
  'A message in a chat.',
);

/**
 * `POST /chat/sessions` (CHT-02): the pre-chat form. `email` is a claim, never proof: it never
 * links the chat to an existing customer. A chat links to a customer only on a verified identity
 * (a portal session, or the signed identity of IAM-08); otherwise the requester is a new,
 * unverified person (ADR 0008 section 14, option B). Five chats a minute per IP address (429).
 */
export const StartChatRequest = named(
  'StartChatRequest',
  z.strictObject({
    name: z.string().trim().min(1).max(200),
    email: z.email().max(254),
    message: z.string().trim().min(1).max(10_000),
    client_msg_id: z
      .string()
      .min(1)
      .max(100)
      .optional()
      .describe('Makes a retry of this first message safe'),
  }),
  'The pre-chat form: who is asking and the first message.',
);

/**
 * The widget's two values (ADR 0008 section 14). Replace both stored values with every answer
 * that carries this object: the earlier `visitor_token` stops working.
 */
export const VisitorCredentials = named(
  'VisitorCredentials',
  z.object({
    visitor_token: z
      .string()
      .max(4096)
      .describe(
        'Opaque. Keep it in localStorage only (CHT-01) and send it only to POST /widget/sessions',
      ),
    visitor_token_expires_at: Timestamp.describe(
      'After this the chat cannot be resumed and a new one starts (CHT-03)',
    ),
    visitor_jwt: z
      .string()
      .max(4096)
      .describe(
        'Send as Authorization: Bearer on widget chat operations and in the socket handshake. ' +
          'Bound to this workspace and, once a chat exists, to that chat',
      ),
    visitor_jwt_expires_at: Timestamp.describe(
      'Call POST /widget/sessions before this to get the next one',
    ),
  }),
  'The visitor token the widget stores and the JWT it calls the API with.',
);

/** The new chat and the credentials now bound to it. They replace the ones used for the call. */
export const StartChatResponse = named(
  'StartChatResponse',
  z.object({ chat_session: ChatSession, credentials: VisitorCredentials }),
  'A started chat and the visitor credentials bound to it.',
);

/** `POST /chat/sessions/{id}/messages` (CHT-05). */
export const SendChatMessageRequest = named(
  'SendChatMessageRequest',
  z.strictObject({
    client_msg_id: IdempotencyKey.describe(
      'Chosen by the sender; a retry with the same value returns the stored message',
    ),
    body: z.string().trim().min(1).max(10_000).describe('Plain text, 10,000 characters at most'),
    attachment_ids: z
      .array(Uuid)
      .max(10)
      .optional()
      .describe('IDs returned by POST /chat/sessions/{id}/uploads'),
  }),
  'A message to send in a chat.',
);

/** One message. */
export const ChatMessageResponse = named(
  'ChatMessageResponse',
  z.object({ message: ChatMessage }),
  'One chat message.',
);

/** A page of messages, oldest first. */
export const ChatMessageListResponse = named(
  'ChatMessageListResponse',
  listResponse('messages', ChatMessage),
  'A page of chat messages in sequence order.',
);

/** `POST /chat/sessions/{id}/transfer` (CHT-07): name a group or an agent, not both. */
export const TransferChatRequest = named(
  'TransferChatRequest',
  z
    .strictObject({
      group_id: Uuid.optional(),
      agent_id: Uuid.optional(),
      note: z.string().trim().max(2000).optional().describe('An internal note, agents only'),
    })
    .refine((body) => (body.group_id === undefined) !== (body.agent_id === undefined), {
      message: 'Choose a group or an agent',
    }),
  'Hands a chat to a group or an agent.',
);

/** `POST /chat/sessions/{id}/end` (CHT-07). */
export const EndChatRequest = named(
  'EndChatRequest',
  z.strictObject({
    status: z
      .enum(['pending', 'solved'])
      .optional()
      .describe('The ticket status after the chat; solved when left out'),
  }),
  'Ends a chat for everyone.',
);

/** One chat session. */
export const ChatSessionResponse = named(
  'ChatSessionResponse',
  z.object({ chat_session: ChatSession }),
  'One live chat.',
);

/** `PUT /agents/me/presence` (CHT-04). */
export const SetPresenceRequest = named(
  'SetPresenceRequest',
  z.strictObject({ presence: Presence }),
  'Sets the caller presence.',
);

/** The presence now in force. */
export const PresenceResponse = named(
  'PresenceResponse',
  z.object({ presence: Presence }),
  'The presence of the calling agent.',
);

export const startChatSession = defineOperation({
  operationId: 'startChatSession',
  method: 'POST',
  path: '/chat/sessions',
  tag: 'Chat',
  summary: 'Start a chat (widget)',
  description:
    'Needs the visitor JWT from POST /widget/sessions. Creates the chat ticket with channel ' +
    'chat, stores the first message and returns new credentials bound to the chat, which ' +
    'replace the ones used (CHT-02). The requester is linked to an existing customer only on ' +
    'a verified identity (a portal session, or the signed identity of IAM-08). The typed ' +
    'email is a claim: it never links the chat to an existing customer, and the status and ' +
    'body are the same whether or not it belongs to one; the requester is then a new, ' +
    'unverified person (ADR 0008 section 14). ' +
    'Five chats a minute per IP address (429). A JWT already bound to a chat that is ' +
    'queued or active is a 409. When the access mode refuses the visitor the answer is 403 ' +
    '(TEN-05). Refusing a chat never depends on whether the email already belongs to a ' +
    'customer. In Closed mode a chat start without the signed identity (IAM-08) is always 403.',
  access: { kind: 'visitor_token', capability: 'ticket.create' },
  headers: unsafeHeaders,
  body: StartChatRequest,
  responses: { 201: { description: 'The chat and its token', schema: StartChatResponse } },
  errors: [409, 422],
});

export const listChatMessages = defineOperation({
  operationId: 'listChatMessages',
  method: 'GET',
  path: '/chat/sessions/{id}/messages',
  tag: 'Chat',
  summary: 'List the messages of a chat (widget)',
  description:
    'Oldest first, public messages only. The widget calls it with after_seq when it sees a gap ' +
    'or polls without a socket (PRD section 16). A token for another chat is a 404.',
  access: { kind: 'visitor_token', capability: 'ticket.read' },
  params: chatSessionParams,
  query: listQuery(null, {
    after_seq: z.coerce
      .number()
      .int()
      .min(0)
      .optional()
      .describe('Only messages with a higher sequence number'),
  }),
  responses: { 200: { description: 'A page of messages', schema: ChatMessageListResponse } },
});

export const sendChatMessage = defineOperation({
  operationId: 'sendChatMessage',
  method: 'POST',
  path: '/chat/sessions/{id}/messages',
  tag: 'Chat',
  summary: 'Send a chat message (widget)',
  description:
    'Stored as plain text. A retry with the same client_msg_id returns the stored message with ' +
    '200 and stores nothing new (CHT-05a). A message over 10,000 characters is a 400.',
  access: { kind: 'visitor_token', capability: 'ticket.comment.public' },
  params: chatSessionParams,
  headers: unsafeHeaders,
  body: SendChatMessageRequest,
  responses: {
    200: { description: 'The message was already stored', schema: ChatMessageResponse },
    201: { description: 'The new message', schema: ChatMessageResponse },
  },
  errors: [409, 422],
});

/** A chat and one of its files in a path. */
export const chatAttachmentParams = z.object({ id: Uuid, attachment_id: Uuid });

export const createChatUpload = defineOperation({
  operationId: 'createChatUpload',
  method: 'POST',
  path: '/chat/sessions/{id}/uploads',
  tag: 'Chat',
  summary: 'Start a file upload in a chat (widget)',
  description:
    'The visitor twin of POST /uploads, added for CHT-06, whose scenarios cannot pass without ' +
    'it: a visitor has no session. Same rules: a declared size over 20 MB or a type that is not ' +
    'allowed is a 422 naming the field; the scan checks the real content. Only while the chat is ' +
    'queued or active (409 otherwise). Send the returned attachment_id in a message.',
  access: { kind: 'visitor_token', capability: 'ticket.comment.public' },
  params: chatSessionParams,
  headers: unsafeHeaders,
  body: CreateUploadRequest,
  responses: { 201: { description: 'The upload slot', schema: UploadResponse } },
  errors: [409, 422],
});

export const downloadChatAttachment = defineOperation({
  operationId: 'downloadChatAttachment',
  method: 'GET',
  path: '/chat/sessions/{id}/attachments/{attachment_id}/download',
  tag: 'Chat',
  summary: 'Get a download link for a file in a chat (widget)',
  description:
    'The visitor twin of GET /attachments/{id}/download (CHT-06). Only a clean file on a ' +
    'public message of this chat; a file of another chat or workspace, or on an internal note, ' +
    'is a 404. A file that is still scanning is a 409.',
  access: { kind: 'visitor_token', capability: 'ticket.read' },
  params: chatAttachmentParams,
  responses: {
    200: { description: 'A link valid for 5 minutes', schema: AttachmentDownloadResponse },
  },
  errors: [409],
});

export const transferChatSession = defineOperation({
  operationId: 'transferChatSession',
  method: 'POST',
  path: '/chat/sessions/{id}/transfer',
  tag: 'Chat',
  summary: 'Transfer a chat to a group or an agent',
  description:
    'A group or agent of another workspace is a 404 ("Group not found"); nobody available in ' +
    'the group is a 422 and the chat stays with the caller (CHT-07). A visitor gets 403.',
  access: { kind: 'session', capability: 'chat.transfer' },
  params: chatSessionParams,
  headers: unsafeHeaders,
  body: TransferChatRequest,
  responses: { 200: { description: 'The chat after the transfer', schema: ChatSessionResponse } },
  errors: [409, 422],
});

export const endChatSession = defineOperation({
  operationId: 'endChatSession',
  method: 'POST',
  path: '/chat/sessions/{id}/end',
  tag: 'Chat',
  summary: 'End a chat',
  description:
    'Saves the transcript to the ticket and sets its status (CHT-07). A visitor gets 403.',
  access: { kind: 'session', capability: 'chat.accept' },
  params: chatSessionParams,
  headers: unsafeHeaders,
  body: EndChatRequest,
  responses: { 200: { description: 'The ended chat', schema: ChatSessionResponse } },
  errors: [409, 422],
});

export const setAgentPresence = defineOperation({
  operationId: 'setAgentPresence',
  method: 'PUT',
  path: '/agents/me/presence',
  tag: 'Chat',
  summary: 'Set my presence',
  description:
    'Heartbeats from the socket keep it alive; this sets it explicitly (PRD section 16).',
  access: { kind: 'session', capability: 'chat.accept' },
  headers: unsafeHeaders,
  body: SetPresenceRequest,
  responses: { 200: { description: 'The presence now set', schema: PresenceResponse } },
  errors: [409, 422],
});

/** Every Chat operation, in the order of PRD section 15. */
export const chatOperations = [
  startChatSession,
  listChatMessages,
  sendChatMessage,
  createChatUpload,
  downloadChatAttachment,
  transferChatSession,
  endChatSession,
  setAgentPresence,
] as const;
