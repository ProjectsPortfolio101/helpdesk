# Data model (ARCH-01a)

The initial MVP schema from PRD section 14, as built by `packages/db/migrations/0001` to `0011`.
Decisions: ADR 0002 (tenancy and RLS), ADR 0003 (IDs and ticket numbers), ADR 0004 (files).

How to read it:

- Every table except `tenant` and `schema_migration` has `tenant_id` and the ADR 0002 policy. The
  line from `tenant` to each table is left out to keep the picture readable.
- Every tenant-owned primary key starts with `tenant_id`: `(tenant_id, id)` for tables with their
  own `id`, the parent keys for link tables (ADR 0003). Every foreign key carries `tenant_id`.
- Not in this story: `ticket_event`, `outbox_event`, `audit_event` (ARCH-01b, #113) and the sign-in
  tables (ADR 0005, ARCH-02c). The exact columns are in the migrations, which are the source of truth.
- `ticket_event` and `outbox_event` are designed in ADR 0006, `audit_event` in ADR 0007, and how a
  change travels through them is drawn in `event-flow.md`. They are not built yet: migrations
  `0012` to `0014` add them, and this diagram is updated in the same change.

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
  ticket ||--o| chat_session : "is a live chat"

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
  ticket ||--o{ ai_call_log : "is about"
```

Tables with no relationship beyond `tenant_id`: `trigger`, `sla_policy`, `slack_connection`,
`email_domain`, `allow_block_rule`, `suspended_email`, `intent`. `schema_migration` is bookkeeping.
