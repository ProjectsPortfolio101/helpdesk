# Data model (ARCH-01a, ARCH-01b, ARCH-05)

The initial MVP schema from PRD section 14, as built by `packages/db/migrations/0001` to `0014`.
Decisions: ADR 0002 (tenancy and RLS), ADR 0003 (IDs and ticket numbers), ADR 0004 (files),
ADR 0006 (ticket event log and outbox), ADR 0007 (audit log).

How to read it:

- Every table except `tenant` and `schema_migration` has `tenant_id` and the ADR 0002 policy. The
  line from `tenant` to each table is left out to keep the picture readable.
- Every tenant-owned primary key starts with `tenant_id`: `(tenant_id, id)` for tables with their
  own `id`, the parent keys for link tables (ADR 0003). Every foreign key carries `tenant_id`.
- Not yet built: the sign-in tables (ADR 0005, ARCH-02c). The exact columns are in the
  migrations, which are the source of truth.
- **Chat (ARCH-05).** A conversation is its own record and never a ticket. The merged
  `chat_session` table (`0005`) and `comment.chat_seq` and `comment.client_msg_id` (`0004`) were
  built for "a chat is a ticket"; they are not drawn below and are replaced by a later migration
  (ADR 0014 section 17). The conversation tables are in the second diagram: designed in ADR 0014
  to 0016, not yet built.
- `ticket_event` (`0012`) and `outbox_event` (`0013`) are designed in ADR 0006, `audit_event`
  (`0014`) in ADR 0007; how a change travels through them is drawn in `event-flow.md`.
- **Append-only:** `ticket_event` and `audit_event` (`APPEND_ONLY_TABLES` in
  `packages/db/src/tables.ts`). The app roles may only SELECT and INSERT them; UPDATE, DELETE and
  TRUNCATE raise `42501`. A ticket's events go only with the ticket (foreign key cascade).
- `audit_event` has no foreign key to `user` or to its target on purpose (ADR 0007): the log
  outlives what it describes. The dotted lines below are logical links, not constraints.

```mermaid
erDiagram
  tenant ||--|| tenant_settings : "has settings"
  tenant ||--o| ticket_counter : "numbers tickets"

  organization ||--o{ organization_domain : "owns domains"
  organization ||--o{ user : "has members"
  group ||--o{ group_membership : "has"
  user ||--o{ group_membership : "is in"

  user ||--o{ ticket : "requests, submits, is assigned"
  group ||--o{ ticket : "is routed"
  organization ||--o{ ticket : "is about"
  ticket ||--o{ ticket : "follow-up of"
  ticket ||--o{ comment : "has"
  user ||--o{ comment : "writes"
  comment ||--o{ attachment : "carries"
  ticket ||--o{ ticket_field_value : "has"
  ticket_field ||--o{ ticket_field_value : "defines"
  ticket ||--o{ ticket_cc : "copies in"
  user ||--o{ ticket_cc : "is copied"
  ticket ||--|| ticket_metrics : "is measured by"
  ticket ||--o{ ticket_event : "history, ordered by seq"
  user |o--o{ ticket_event : "acted"
  comment |o--o{ ticket_event : "added in"

  user ||--o{ view : "owns personal"
  user ||--o{ macro : "owns personal"
  automation ||--o{ automation_fire : "fired"
  ticket ||--o{ automation_fire : "for"
  schedule ||--o{ holiday : "closes on"
  ticket ||--o{ ticket_sla_timer : "is timed by"

  kb_category ||--o{ kb_section : "contains"
  kb_section ||--o{ kb_article : "contains"
  kb_article ||--o{ kb_translation : "one per locale"
  kb_article ||--o{ kb_revision : "history"
  kb_revision ||--o| kb_translation : "is published as"
  kb_article ||--o{ kb_feedback : "is rated"
  kb_article ||--o{ attachment : "carries"

  webhook ||--o{ webhook_delivery : "attempts"
  outbox_event ||--o{ webhook_delivery : "is delivered by"
  ticket ||--o{ ai_call_log : "is about"

  user |o..o{ audit_event : "acted (no foreign key)"
```

## Conversations (designed: ADR 0014, ADR 0015, ADR 0016; built by the enabler story before CHT-02a)

Every table here has `tenant_id`, a key and foreign keys that start with it, forced RLS with
the ADR 0002 policy, and a row in `tenant-isolation.integration.test.ts`. The lines to `tenant`
are left out. Columns are listed in ADR 0014 section 2 and ADR 0015 section 1.

```mermaid
erDiagram
  tenant ||--o| conversation_counter : "numbers conversations"
  conversation ||--o{ conversation_message : "public messages (seq) and notes, ordered by staff_seq"
  conversation ||--o{ conversation_event : "what happened, ordered by staff_seq (append-only)"
  conversation ||--o{ conversation_offer : "was offered to"
  conversation ||--o{ conversation_read : "read position, per agent"
  conversation ||--o{ conversation_ticket : "made (origin: agent, offline_message, email_reply)"
  ticket ||--o| conversation_ticket : "came from"
  conversation |o--o{ transcript_note : "copied into (kept when the conversation is deleted)"
  comment ||--o| transcript_note : "kind transcript holds"
  user |o--o{ conversation : "is the linked customer (customer_id)"
  user |o--o{ conversation : "has it, or had it (agent_id, previous_agent_id)"
  group |o--o{ conversation : "queue (group_id)"
  user ||--o{ conversation_offer : "is asked"
  user ||--o{ conversation_read : "has read up to"
  user |o--o{ conversation_message : "agent wrote (author_id; NULL for a visitor)"
  user |o--o{ transcript_note : "is about (customer_id)"
  conversation |o--o{ attachment : "owns files (conversation_id)"
  conversation_message |o--o{ attachment : "carries"
  attachment ||--o{ attachment_share : "is also shown on"
  comment ||--o{ attachment_share : "a transcript note shows"

  conversation {
    uuid id PK
    integer number "per workspace"
    uuid visitor_id "the browser; not a foreign key"
    uuid customer_id FK "NULL: never linked"
    text link_method "portal_session, signed_identity, agent_confirmed"
    text visitor_name "typed; personal data"
    text visitor_email "typed; personal data; never matched for a visitor"
    uuid group_id FK
    uuid agent_id FK "NULL while waiting"
    timestamptz waiting_since
    timestamptz first_accepted_at
    timestamptz ended_at
    text end_reason "agent_ended, visitor_ended, silence, visitor_left, missed"
    integer last_seq
    integer last_staff_seq
    timestamptz oldest_unanswered_at
    text rating_choice "great, okay, not_good"
    text rating_comment "up to 500; personal data"
  }
  conversation_message {
    uuid id PK
    integer staff_seq "every entry staff see"
    integer seq "public messages only"
    boolean public
    text sender "visitor, agent, system"
    uuid client_msg_id
    text body "plain text, up to 10,000; personal data"
  }
  conversation_ticket {
    integer conversation_number "copied at insert, so a ticket read needs no conversation row"
    uuid conversation_id PK
    uuid ticket_id PK
    text origin
    uuid transcript_comment_id
  }
```

- A visitor is not a `user` row: there is no line from `user` to a visitor (ADR 0016 R1).
- No line joins `conversation` to `ticket` except through `conversation_ticket`: a ticket exists
  only once an agent (or the offline form, or an email reply) makes one.
- A stored file has one `attachment` row. A ticket shows a chat's file through
  `attachment_share`; the file is deleted when no owner and no share is left (ADR 0014 R21).

Tables with no relationship beyond `tenant_id`: `trigger`, `sla_policy`, `slack_connection`,
`email_domain`, `allow_block_rule`, `suspended_email`, `intent`. `outbox_event.payload` and
`audit_event.target_id` name other rows by ID only, with no foreign key. `schema_migration` is
bookkeeping.
