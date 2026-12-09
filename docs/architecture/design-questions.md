# Design questions from Mohsin's review (#110)

Answers from ARCH-01a (#11). None of these is built; each says what the data model would need.

## 2. Search results: one mixed list, or grouped by type?

**Grouped by type** (tickets, customers, articles), each group in its own order.

Why: Postgres scores each kind differently. Full-text rank (`ts_rank`) depends on how long the
text is and how it is weighted, and a trigram score (`pg_trgm`, used for names and email addresses)
is a different scale altogether. A ticket scoring 0.4 and a customer scoring 0.4 are not equally
good matches, so one merged list would be ordered by a number that means nothing. Three short
lists are also three simple queries, each sealed by RLS.

Data-model impact: none now. The search story adds a search column to `ticket` and `comment` with
an expand migration (`kb_translation.search_vector` already exists). ADR 0002 explains why search
scans one tenant's rows instead of using a full-text index.

## 4. Omnichannel linking: solving one conversation solves all

Today each conversation is its own `ticket`, and one person is one `user` row per workspace, so
email, chat and web-form tickets from the same address already share a requester. What is missing
is a way to say "these tickets are one matter".

Data-model impact when a story asks for it: one new tenant-owned table, `ticket_link`
(`tenant_id`, `ticket_id`, `linked_ticket_id`, `kind`), added with an expand migration. Nothing in
today's schema has to change, and `ticket.follow_up_of_id` shows the same pattern. "Solve all"
would be one use case that writes a `ticket_event` for each linked ticket. A chat visitor who gave
no email stays a separate person until they are identified; merging people is a separate decision.

## 5. Owner-configurable customer panel tied to custom fields

Today custom fields exist for tickets only (`ticket_field`, `ticket_field_value`). A customer
panel the owner arranges needs two things:

1. Custom fields on people: `user_field` and `user_field_value`, built like the ticket pair. This
   keeps the one-to-one mapping to Zendesk, which also has separate user fields.
2. The panel layout: an ordered list of field keys, stored as one JSON column on
   `tenant_settings`.

Both are expand migrations. Nothing in today's schema has to change.
