# Design questions from Mohsin's review (#110)

Answers 2, 4 and 5 are from ARCH-01a (#11); answers 1 and 3, at the end, are from ARCH-01b (#113).
None of these is built; each says what the data model would need.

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

Updated by ARCH-05 (10 Dec 2026): "conversation" now means a live chat, which is its own record
and not a ticket (ADR 0014). This question is about tickets: each email or web-form request is
its own `ticket`, and one person is one `user` row per workspace, so tickets from the same
address already share a requester. A chat does not make a ticket by itself. An agent turns it
into one or more tickets by hand (CHT-11), each linked to the chat through `conversation_ticket`,
and a chat is linked to a customer only on a verified identity or after an agent confirms a
suggested match (ADR 0016). What is missing is a way to say "these tickets are one matter".

Data-model impact when a story asks for it: one new tenant-owned table, `ticket_link`
(`tenant_id`, `ticket_id`, `linked_ticket_id`, `kind`), added with an expand migration. Nothing in
today's schema has to change, and `ticket.follow_up_of_id` shows the same pattern. "Solve all"
would be one use case that writes a `ticket_event` for each linked ticket. Tickets made from the
same chat can already be found together: they share a `conversation_ticket.conversation_id`.

## 5. Owner-configurable customer panel tied to custom fields

Today custom fields exist for tickets only (`ticket_field`, `ticket_field_value`). A customer
panel the owner arranges needs two things:

1. Custom fields on people: `user_field` and `user_field_value`, built like the ticket pair. This
   keeps the one-to-one mapping to Zendesk, which also has separate user fields.
2. The panel layout: an ordered list of field keys, stored as one JSON column on
   `tenant_settings`.

Both are expand migrations. Nothing in today's schema has to change.

## 1. Audit log filters, and what the design makes cheap to query

Filter by **Area** first (as designed), then **action type** inside the area, **actor**,
**object** ("this rule", "this person") and **date range**. Offer IP as a link on a row ("other
events from this address"), not as a box to type in. Design: ADR 0007.

| Filter | Cost | Why |
| --- | --- | --- |
| Date range, newest first (the default list) | Cheap | Index on time |
| Area | Cheap | Index on area and time |
| Action type | Cheap | Uses the area index, then checks the action |
| Actor | Cheap | Index on actor and time. "System" and "Not signed in" are two extra choices |
| Object | Cheap | Index on object and time: "who changed this rule" |
| IP address | Works, exact address only | No index: it scans the chosen date range. The address is shown for 30 days; after that only "same address" can be matched, through a hash |
| Several filters at once | Fine | One index finds the rows, the others are checked row by row; a workspace's log is small |

Not offered: search inside the before and after values, address ranges, sorting by anything but
time, and a total count of matches (pages use "more" like every other list). The CSV export uses
the same filters. The areas are stored on each row as `sign_in`, `team`, `rules`, `settings` and
`data`; the design should confirm that list (ADR 0007, question 3).

## 3. Reports: which metrics the `ticket_event` log can compute reliably

The log records every change with its source, the person, the old and new value and a gapless
position per ticket (ADR 0006). That decides what it can and cannot answer:

| Metric | From `ticket_event`? | Use |
| --- | --- | --- |
| First reply time | Yes | The first row whose comment is a public agent reply, minus creation. Stored copy: `ticket_metrics.first_reply_at` |
| Resolution time (first and full), reopen rate, requester wait (time in Pending) | Yes | Status changes carry old and new value, in order |
| Solved by a person or by an automation | Yes | `source` |
| One-touch resolution, replies and solves per agent | Yes | Actor and comment on each row |
| SLA breaches and attainment | Partly | A breach is time passing, not a change: the log has a row only when the SLA job notices one. Report from `ticket_sla_timer`, which holds targets, pauses and breach times |
| Chat wait time, first reply, duration, missed, ended after silence, turned into tickets, per agent | No | The `conversation` row (`started_at`, `first_accepted_at`, `ended_at`, `end_reason`, `agent_id`), `conversation_message` for the first agent reply, `conversation_offer` for declines, `conversation_ticket` for conversions (ADR 0014, ADR 0015; PRD section 19) |
| Chat rating score | No | `conversation.rating_choice` (CHT-12, ADR 0014 section 10). There is still no rating for tickets |

Four limits the Reports redesign should know:

1. **Business hours.** A schedule change is not versioned, so a business-hours figure recomputed
   later can differ from what was true on the day. Show the stored values (`ticket_metrics`,
   `ticket_sla_timer`); use the log to explain a number, not to produce it.
2. **Retention.** Deleting old tickets (PRV-03) deletes their history, so totals for old periods
   fall unless RPT-01 stores period totals. That needs a decision in RPT-01.
3. **Customer actions** have no `source` value yet (ADR 0006, question 1). Until that is decided,
   "reopened by the customer" is told apart by the actor's role, not by `source`.
4. **By date across a workspace.** The log is indexed by ticket, not by date. Date-range reports
   should read `ticket` and `ticket_metrics`; RPT-01 adds an index if it must read the log by date.

Erasure (PRV-02) does not change any of these metrics: it removes typed text only.

Recommendation: build the ticket report on the "Yes" rows and SLA attainment from the timers.
Build the conversation report from the conversation tables, and never add the two together
(PRD section 19). Two limits for the conversation report: deleting old conversations (PRV-06,
90 days for unlinked ones) lowers past totals unless RPT-01 stores period totals, the same
decision as limit 2 above; and "missed" needs the PRD line named in ADR 0015 (conflict 2).
