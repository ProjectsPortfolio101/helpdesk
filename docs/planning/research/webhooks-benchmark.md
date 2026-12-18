# How do competitors do webhooks, and how should ours be built?
Brief: 10 Dec 2026 · Sources dated Nov 2022 to Nov 2026, most undated · Vendors: Zendesk (deep), Intercom (deep), Freshdesk (docs-only), Freshchat (docs-only, old page), HubSpot (deep), LiveChat/Text platform (docs-only, thin), Crisp (deep), Help Scout (docs-only); references Standard Webhooks, Stripe, GitHub (docs-only) · Web calls: 46 of about 45 (2 rejected by the tool, 4 were 404s, 3 were redirects)
Key: [F] fact read in full · [I] inference · [O] opinion · [?] not found. Confidence: High · Medium · Low · Not verified
Read caveat: every page was read through a summarising tool, and most pages show no date (only Freshdesk, Freshchat, Crisp x2 do). "[F]" means the summary stated it, not that I saw the raw page. Today is 10 Dec 2026; all pages read that day.

## Question card
- **Decision:** what to build in INT-01 (tenant webhooks) and which conversation events to send, before the PRD is changed.
- **Question for evidence:** for 7 helpdesk/chat vendors and 3 reference products, what events, payload size, signing, retry and set-up controls do tenants get, and where do developers complain?
- **Hypotheses (neutral):** H1 our design matches or beats the small-business helpdesk norm. H2 the market is simpler than our design, so we are over-building. H3 (rival) the market splits into "fat" and "thin" payloads, and our no-API-callback MVP makes the thin style unusable for us.
- **What would change the decision:** a vendor sending chat message text by default without complaint (raises the case for text); most vendors using thin payloads with working replay (lowers the case for fat conversation events).
- **Out of scope:** inbound webhooks, Slack, AI, pricing of our own plans.

## Bottom line
Our design is at or above the market on most points (signing, replay window, retries, delivery log, redelivery) and the single real weak spot is the conversation events: IDs and times only, with no way for a receiver to fetch more in the MVP. Confidence Medium (docs mostly undated; two vendors thin).
- **H1 Supported on mechanics (2 of 8 vendors match our signing, none beat it; 5 of 8 are weaker or silent on retries) [F/I].** Only HubSpot (HMAC-SHA256, 5-minute window) and Zendesk (HMAC-SHA256 with timestamp) sign in a way comparable to ours. Intercom and Help Scout use SHA-1 with no timestamp. Crisp website hooks and LiveChat are not signed in the HMAC sense. Freshdesk documents no signing. High for the named facts, Medium overall.
- **H3 Partly supported [I].** Thin is real (HubSpot: IDs only, no message text; Stripe now recommends thin for new integrations). But HubSpot and Stripe receivers can call an API back. Ours cannot in the MVP, so our IDs-and-times conversation events give a receiver almost nothing to act on. Medium.
- **H2 Not supported [F].** Chat text is sent by 3 of 8 vendors (Intercom, Freshchat, Crisp), withheld by 1 (HubSpot), and not established for 4 (Zendesk, Freshdesk, LiveChat, Help Scout). Our "no text, no visitor email" is a privacy choice stricter than most of the market, not a market norm. Medium.
- **Ordering is never promised (Zendesk, Intercom, HubSpot, Stripe; none of the others promise it) and duplicates happen (4 of 4 that discuss it) [F].** Our design is silent on ordering. High.
- **Our design has no stated secret rotation, no IP list, no "stop on 410 Gone" rule, no attempt-number header.** Stripe, Zendesk, the Standard Webhooks spec and Intercom/Help Scout (410) cover one or more of these. Medium.

## What I could not establish
- LiveChat: retries, timeout, auto-disable, delivery log and whether `incoming_event` carries message text were not on 3 pages read (docs.text.com host). Someone with a LiveChat developer account could settle it by registering a test webhook.
- Freshchat: the only docs page read is dated 16 Dec 2022; retry and timeout not stated. Four 404s on its developer host.
- Zendesk: exact event count (10 domains listed, names on sub-pages that 404'd) and whether Messaging events carry message text. Plan page 404s too.
- Intercom: whether `conversation.user.created` carries the first message text. A community thread says the webhook conversation object lacks some parts that the REST one has (Low).
- Help Scout: plan gate, roles, whether payload V3 differs (one search said V2 is deprecated; the page read describes v2).
- Delivery-log retention for Intercom, Help Scout, HubSpot, Freshdesk, LiveChat: not found. GitHub's retention was not on the two pages read.
- Complaints: reached only forum threads surfaced by search summaries; stackoverflow was refused by the search tool; G2/Capterra not searched. Developer-forum evidence is Low everywhere.
- Zendesk, Intercom, HubSpot setup screens were not seen (no trials, by rule). A human could check for a "test" button in Intercom and HubSpot.

## Patterns (alphabetical)
- **A. Admin-screen webhooks in the helpdesk (Crisp website hooks, Freshdesk, Help Scout, Zendesk).** An admin picks events or rules in settings and pastes a URL. A 6-agent team can wire Zapier-style tools alone. Weak signing and thin delivery logs are the cost (Crisp website hooks unsigned, 2 s timeout; Freshdesk no signing documented; Help Scout SHA-1).
- **B. Developer-app webhooks (HubSpot, Intercom, LiveChat; Crisp plugin hooks; Freshchat is settings-tile but RSA-signed).** Webhooks belong to an app or marketplace plugin, not to the tenant admin. Better signing and API callback; a small team needs a developer or a connector. 
- **C. Reference model (Standard Webhooks, Stripe, GitHub).** Signed with a timestamp, secret rollover, long retry window, delivery history, manual resend (Stripe, GitHub).
- **D. Rule-driven webhooks (Zendesk triggers/automations, Freshdesk automations).** The webhook is an action of a rule; the admin writes the JSON body with placeholders. Flexible, but the body is whatever the admin writes.

## Comparison table: vendors
Cells: same / stronger / weaker / unknown, relative to our design as a receiving developer sees it. Source date column below.

| Our design point | Zendesk | Intercom | Freshdesk / Freshchat | HubSpot | LiveChat | Crisp | Help Scout |
| --- | --- | --- | --- | --- | --- | --- | --- |
| HMAC-SHA256 over timestamp+body | same [F] (base64, optional) | weaker [F] (HMAC-SHA1, body only) | weaker [?] none documented / different (RSA, Chat) | same [F] (v3) | weaker [F] (shared key in body) | same [F] plugin hooks only; website hooks unsigned | weaker [F] (HMAC-SHA1, body only) |
| 5-minute replay window documented | unknown (no value) | weaker (no timestamp) | unknown | same [F] | weaker | unknown | weaker |
| Secret shown once | weaker (revealable; reset) | unknown | unknown / (key from settings tile) | unknown (app client secret) | same [F] ("disappears on refresh") | unknown | unknown |
| Retries over about 32 h | weaker [F] (3 to 5 tries; gaps unstated) | weaker [F] (1 retry at 1 min) | same [F] (every 30 min, 48 calls = 24 h) | same [F] (10 over 24 h) | unknown | unknown | unknown (10 tries, growing gaps) |
| 10 s timeout | same (12 s) | weaker (5 s) | unknown | weaker (5 s) | unknown | weaker (2 s) | unknown |
| Auto-disable after 50 failures | weaker [F] (pause only, never disables) | same-ish [F] (pause 15 min; private apps suspended after 7 days) | weaker (email admins only) | unknown | unknown | weaker (1 min pause) | same-ish [F] (off after 10 discarded events) |
| Delivery log 14 days | weaker [F] (7 days) | unknown | weaker (email only) | unknown | unknown | weaker (last call status) | unknown |
| Manual redelivery | weaker [?] none found | unknown | unknown | unknown | unknown | unknown | unknown |
| Test button | same [F] | unknown | weaker (suggests external tools) | unknown | unknown | unknown | unknown |
| Event filters per webhook | same / stronger (trigger conditions) | same [F] | stronger (rule conditions) | same | same, plus filters [F] | same [F] | same (customer.created unfiltered) |
| Event ID for de-duplication | same [F] (`id`) | unknown | unknown | weaker [F] (eventId not guaranteed unique) | unknown | unknown (attempt-count header) | weaker [?] no ID |
| Chat text withheld | n/a (unknown) | stronger [I] (sends text, Low) | stronger [F] (Freshchat sends text, no email) | same [F] (IDs only) | unknown | stronger [F] (text in `content`) | unknown |
| Who creates | same (admin or custom-role agent) | weaker (developer app) | same (admin) | weaker (app developer) | weaker (app) | same (admin) / plugin | same (UI, role unstated) |

## Comparison table: references
| Our design point | Standard Webhooks v1.0.0 | Stripe | GitHub |
| --- | --- | --- | --- |
| Signature | HMAC-SHA256 over `id.timestamp.payload`; `webhook-*` headers: different but same strength [F] | `t=,v1=` HMAC-SHA256 over `t.payload`: same as ours [F] | `X-Hub-Signature-256` HMAC-SHA256, no timestamp: weaker [F] |
| Replay window | tolerance required, no value: unknown | 5 min in libraries: same [F] | none: weaker |
| Secret rotation | several signatures in one header: stronger [F] | roll with up to 7 days overlap: stronger [F] | unknown |
| Retries | multi-day, 410 = disable, 429/502/504 = slow down: stronger [F] | up to 3 days, live mode: stronger [F] | none automatic; redelivery by hand or API: weaker [F] |
| Timeout | 15 to 30 s recommended: stronger | not stated: unknown | 10 s: same [F] |
| Log / replay | not specified | event list; resend 15 days (dashboard), 30 days (CLI): stronger [F] | manual redelivery, same `X-GitHub-Delivery` ID [F]; retention not read |
| IP list | not specified | published: stronger [F] | `/meta` endpoint: stronger [F] |
| Payload | full or thin, both allowed, keep under about 20 KB | thin recommended for new; snapshot (full) still offered | full |

## Per-vendor facts (one line per requirement; page undated unless stated)
1. **Zendesk** (Medium). Webhooks API or Admin Center, 10 event domains (Ticket, User, Organization, Article, Messaging, others) [F]; or attach to a trigger or automation, never both [F]. Full envelope: `type, account_id, id, time, zendesk_event_version, subject, detail, event` [F]. Trigger bodies are admin-written JSON/XML/form, up to 16,000 characters [F]. Auth: API key, basic or bearer; up to 5 custom headers (HTTPS only) [F]. Reset of the signing secret takes effect for new requests at once; servers must update [F]. 12 s timeout; retries of 409 up to 3, timeouts up to 5, 429/503 only with `retry-after` under 60 s; circuit breaker at 70% errors or over 1,000 errors in 5 minutes, not under 100 requests; "consecutive failed requests won't deactivate the webhook" [F]. Activity log 7 days [F]. Delivery is "best attempt"; no ordering guarantee; duplicates possible (search summary of docs, not read in full). Support-page conflict: 3 vs 5 retries (search summary). Plans: Team, Professional or Enterprise; trial accounts capped at 10 webhooks and 60 calls a minute [F]. Messaging platform (Sunshine) webhooks: 5 tries over 15 minutes, 20 s timeout (search summary only, Low).
2. **Intercom** (Medium). Developer Hub app, not created through API; paid or development workspace [F]. 115 topics: 22 conversation, 17 contact, 16 ticket, 5 company, 55 other [F]. Envelope `notification_event` with `data.item` full object, `delivery_attempts`, `first_sent_at` [F]. Signing `X-Hub-Signature`, `sha1=` HMAC (SHA-1) [F]. 5 s to answer (under 500 ms gets priority); retry once after 1 minute, then failed; 410 disables; 429 throttles up to 2 h then drops; pause 15 min after over 1,000 consecutive errors in 15 min; private apps suspended after 7 days of errors, "Set live" to resume [F]. "No guarantee on the order"; duplicates if answer takes over 5 s [F]. Same outbound IP ranges as all Intercom traffic [F]. Rate: 150,000 events a minute US [F].
3. **Freshdesk** (Medium; page 29 Jan 2026, current). "Trigger Webhook" automation action on ticket creation or update; GET/POST/PUT/PATCH/DELETE; JSON/XML; simple or advanced body with placeholders; custom headers; API-key auth [F]. Retry every 30 minutes, 48 calls; admins emailed on failure; 1,000 calls an hour, extra buffered [F]. Growth, Pro, Enterprise [F]. Signing, timeout, delivery log: not stated [?]. Community (Low, about 3 years old): "3 retries in one hour" which contradicts the docs; webhook fired twice, 5 minutes apart, after a 504.
4. **Freshchat** (Low; page 16 Dec 2022, old). Events: `message_create`, `conversation_assignment`, `conversation_resolution`, `conversation_reopen` [F]. Message text in `message_parts`; no email or phone in the examples [F]. `X-Freshchat-Signature`, RSA with SHA-256, checked with a public key from the settings tile [F]; `X-Retry-Count` header [F]. Retry schedule, timeout: not stated [?].
5. **HubSpot** (High on payload, signing, retries; Medium overall). Webhooks API on apps; types: CRM objects plus conversations (creation, deletion, privacyDeletion, propertyChange, `newMessage`) [F]. Thin: `objectId, eventId, subscriptionId, portalId, occurredAt, subscriptionType, attemptNumber`; for new messages only `messageId` and `messageType`, no text [F]. Batches under 100, 10 in flight [F]. Up to 10 retries over 24 h; 5 s timeout [F]. "Does not guarantee ... in the order"; `eventId` not guaranteed unique [F]. 1,000 subscriptions per app [F]. Signing v3 HMAC-SHA256 over method+URI+body+timestamp, `X-HubSpot-Signature-v3`, 5 minutes [F]; v1/v2 are plain SHA-256 [F]. Community (Low): duplicates, propertyChange before create, conflicting 4xx guidance.
6. **LiveChat / Text platform** (Low). API v3.6: 38 webhook actions in 11 categories; `incoming_chat` sends the full chat object; `incoming_event`, `chat_deactivated`, `thread_tagged` [F]. Registered per app Client ID, `secret_key` is sent inside the payload (a shared token, not an HMAC) [F]; up to 3 webhooks per action per Client ID and optional filters (search summary of v3.5 docs). Retries, timeout, disable, log: not found [?].
7. **Crisp** (Medium; reference updated 29 Nov 2026, website-hooks guide 1 Nov 2022). Website hooks: every plan incl. free, set up in dashboard, pick events, no signing, secret as `?key=` in the URL, "less than 2 seconds" to answer, last-call status only [F]. Plugin hooks (marketplace): HMAC-SHA256 of `timestamp;body`, headers `X-Crisp-Signature`, `X-Crisp-Request-Timestamp`, `X-Delivery-Attempt-Count/Limit` [F]; tolerance, retry gaps, timeout not specified; if every attempt fails, deliveries pause about a minute and "some events may never arrive" [F]. 73 events in 15 namespaces; `message:send` carries the text in `content`; the email arrives separately in `session:set_email` [F].
8. **Help Scout** (Medium). Settings > Workspace > Apps > Webhooks; 29 events in 8 groups (12 conversation, 5 Beacon chat, 3 customer, 3 tag, 3 organisation) [F]. Payload is the v2 object; deleted events send only an ID [F]; a sample shows a customer email (secondary file, Low). `X-HelpScout-Signature` HMAC-SHA1, base64, body only; `X-HelpScout-Event`; no event ID [F]. Up to 10 retries, growing gaps; off after 10 or more discarded events; 410 removes [F].

## Movement over time
| Date | Vendor | Event | Source |
| --- | --- | --- | --- |
| 10 Dec 2018 | HubSpot | Retry logic changed from about 13 min to 10 tries over 24 h | HubSpot changelog (search summary) |
| 16 Dec 2022 | Freshchat | Last edit of its webhook page (stale) | Freshworks support |
| 15 Feb 2023 | Zendesk | Incident: too-short timeout caused errors and duplicate events | Zendesk status article (search summary) |
| 29 Jan 2026 | Freshdesk | Page edited; retry and 1,000-an-hour limit stated | Freshdesk support |
| 29 Nov 2026 | Crisp | Web hooks reference updated | docs.crisp.chat |
| Undated, current API | Stripe | Thin events recommended for new integrations | docs.stripe.com |

No trend claimed: 1 or 2 events in a direction from independent vendors, and 6 of 8 pages undated. Thin payloads (Stripe, HubSpot) are an anecdote, not a trend.

## Evidence against the working hypothesis
- H1 (we match or beat): searched for vendors with longer retries, delivery logs, rotation. Found Stripe (3-day retries, 7-day secret overlap, 30-day resend) and the Standard Webhooks multi-signature header: our design is behind them on rotation and retry length. Found no helpdesk vendor ahead of us on signing.
- H2 (market is simpler): found the opposite for text: Intercom, Freshchat and Crisp send chat text. Found no helpdesk vendor with a 14-day log; Zendesk has 7 days.
- H3: no vendor says "we send IDs only because of privacy". HubSpot's reason is not stated. [?]
- Complaint searches (Zendesk, Intercom, HubSpot, Freshdesk): duplicates in 4 of 4, delays in 2 of 4, out-of-order in 1 of 4 (HubSpot), no replay in 1 of 4 (Zendesk idea thread). Nothing found on "payload too thin" except one Intercom thread on missing conversation parts.

## Trade-offs by pattern
| Pattern | Strength (users' words) | Weakness (critics' words) |
| --- | --- | --- |
| Admin-screen/rule-driven (A, D) | "pick events, paste a URL"; Zendesk/Freshdesk let admins shape the body | Zendesk "no way to replay"; Freshdesk retries disputed; Crisp website hooks unsigned |
| Developer-app (B) | signed, versioned, API callback | needs a developer; Intercom cannot create subscriptions by API; HubSpot duplicates and ordering threads |
| Reference model (C) | rollover, long retries, resend | the Standard Webhooks spec leaves the timestamp tolerance open |

## Options for us (unranked)
1. **Keep the INT-01 design and close four small gaps.** Add: secret rollover (both old and new secret valid for a few days), a documented "no ordering guarantee, expect duplicates, use the event ID" note, an attempt-number header, and "answering 410 Gone turns the webhook off". Cheap, stays close to Stripe. Cost: conversation events stay IDs-and-times, so a CRM receiver learns that a chat happened but not what about; with no API in the MVP it cannot ask.
2. **Adopt the Standard Webhooks headers (`webhook-id`, `webhook-timestamp`, `webhook-signature`).** Receivers can use ready-made open-source verifiers, and several signatures per header make rotation easy. Cost: it differs from the Stripe-style header already in INT-01 and the story tests; the spec is v1.0.0 and I read it through a summary; none of the 7 helpdesk vendors uses it [F: not found in any of their pages].
3. **Make the conversation events more useful without sending text.** Either add more safe fields (channel, assigned agent ID, ticket ID, rating, duration, tenant-set tags) or give each webhook an off-by-default "include message text" switch with an admin warning. Cost: more design and privacy review; the switch moves us toward Intercom/Crisp/Freshchat, which send text; fields-only keeps us stricter than the market. Per-webhook event pickers already exist in the design and every vendor has them.

## Questions this does not answer
Which of these a typical 2 to 25 agent tenant would use; real error rates in each vendor; cost of running the retry queue; legal view on chat text in webhooks.

## Evidence log (all read 10 Dec 2026; tier 1 = vendor docs unless noted)
| # | Vendor | URL | Page date | Read how |
| --- | --- | --- | --- | --- |
| 1 | Zendesk | developer.zendesk.com/documentation/webhooks/ | undated | summary |
| 2 | Zendesk | .../webhooks/verifying/ | undated | summary |
| 3 | Zendesk | .../webhooks/webhook-security-and-authentication/ | undated | summary |
| 4 | Zendesk | .../webhooks/creating-and-monitoring-webhooks/ | undated | summary |
| 5 | Zendesk | developer.zendesk.com/api-reference/webhooks/event-types/webhook-event-types/ | undated | summary |
| 6 | Zendesk | support.zendesk.com/hc/en-us/articles/4408839108378 | undated | summary |
| 7 | Zendesk | search: incident 15 Feb 2023, community threads, ideas | 2023 and older (tier 3) | snippet only |
| 8 | Intercom | developers.intercom.com/docs/webhooks, /references/webhooks/webhook-models, /docs/webhooks/webhook-notifications | undated | summary |
| 9 | Intercom | community.intercom.com threads (duplicates, delay, missing parts) | undated (tier 3) | snippet only |
| 10 | Freshdesk | support.freshdesk.com/support/solutions/articles/132589 | 29 Jan 2026 | summary |
| 11 | Freshdesk | community.freshworks.com threads | about 3 years (tier 3) | snippet only |
| 12 | Freshchat | crmsupport.freshworks.com/support/solutions/articles/50000004461 | 16 Dec 2022 (old) | summary |
| 13 | HubSpot | developers.hubspot.com/docs/api-reference/latest/webhooks/guide | undated (API 2026-09) | summary |
| 14 | HubSpot | .../authentication/request-validation | undated | summary |
| 15 | HubSpot | community.hubspot.com threads; 2018 retry changelog | tier 3 / 2018 | snippet only |
| 16 | LiveChat | platform.text.com/docs/management/webhooks; /docs/app-guides/chat-webhooks; config API v3.5 | undated | summary; v3.5 as snippet |
| 17 | Crisp | docs.crisp.chat/references/web-hooks/v1/ | 29 Nov 2026 | summary |
| 18 | Crisp | docs.crisp.chat/guides/web-hooks/website-hooks/ | 1 Nov 2022 | summary |
| 19 | Help Scout | developer.helpscout.com/webhooks/ | undated | summary; llms.txt sample as snippet |
| 20 | Standard Webhooks | github.com/standard-webhooks/standard-webhooks (spec v1.0.0) | undated | summary |
| 21 | Stripe | docs.stripe.com/webhooks | undated | full text |
| 22 | GitHub | docs.github.com/en/webhooks/using-webhooks/{best-practices-for-using-webhooks, handling-failed-webhook-deliveries, validating-webhook-deliveries} | undated | summary |
| 23 | Internal | PRD INT-01 on origin/main (`git show`); PR 203 branch `prd/chat-reports-api` | 10 Dec 2026 | full |

## Method notes
Frame: 14 design points taken from INT-01 before any fetch. Queries aimed at the false case ("missed", "duplicate", "no replay", "not received", "feature request"); no query contained an answer. Searches restricted to vendor hosts first. Pages that 404 or redirect: Zendesk ticket event types, Freshchat developers and support hosts (x2), Crisp api root, Crisp (x2 redirects followed). stackoverflow was refused by the search tool (2 queries lost). No text addressed to AI agents was seen. The Intercom page says both "retried only once" and "if the 2nd retry fails": I report both. No personal or project data was put into any query.
