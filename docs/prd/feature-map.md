# Helpdesk + Live Chat — Stage 2 Feature Map

Dec 6, 2026 · @Mohsin · Signed off 6 Dec 2026. Exported from the Claude Doc
<https://claude.ai/artifact/VBmqDGqP4tzKTTAa25Pj7J> (rev 31). This copy is the source of truth.

## How to read this

The MVP is a multi-tenant helpdesk for global SMBs with 2 to 25 agents: tickets via web form, live chat and email, the core Zendesk admin model, a versioned multilingual knowledge base, and human-reviewed AI assist. Everything else is V1 or later. Target: MVP in 8 to 12 weeks, built with Claude Code, demo-hosted free on a Mac mini.

**Tags**

- **MVP**: ships in the 8 to 12 week build. Cutting anything here needs your sign-off.
- **V1**: the next 2 to 3 months after MVP. The architecture must not block it.
- **Later**: plausible for a commercial product, not designed for now.
- **Won't**: out of scope for this product, with a reason.

**Competitor columns** use Zd = Zendesk, Fd = Freshdesk, Ic = Intercom, Go = Gorgias, HS = Help Scout, Fr = Front, Hb = HubSpot Service Hub, SF = Salesforce Service Cloud (now Agentforce Service). "All" means every one of the eight offers it in some form.

**Locked from discovery**

- Purpose: portfolio piece built to go commercial later. No billing at MVP.
- Tenancy: shared Postgres with `tenant_id` on every row and row-level security. One EU region, `region` field kept on the tenant.
- Stack: TypeScript end to end (Next.js, Fastify, BullMQ, Postgres + Drizzle, Redis, Socket.IO).
- Hosting: Mac mini M4 in Docker with a Cloudflare Tunnel, demo data only. EU managed cloud before the first real customer.
- Auth: email + password for everyone. Customers can link Google or Apple from Security settings. Agents get TOTP 2FA.
- AI: agent assist only, human in the loop. Customer-facing AI agent is the first V1 epic.
- UI: English only, all strings externalised.

The Vaughan book was not available. In its place the admin-model rows draw on Zendesk's official Administrator Guide (June 2013), current Zendesk documentation, the Zendesk API reference, and the best-practice resources in sections 14 and 15.

## Feature map

164 features across 15 areas: 84 MVP, 44 V1, 25 Later, 10 Won't, and 1 pre-launch gate. The MVP is large for 8 to 12 weeks; the cut order if it slips is in the sign-off section.

### 1. Channels

| Feature | Who has it | Tag | Why |
| --- | --- | --- | --- |
| Email in and out (support address, forwarding, threading, reply-above-this-line parsing) | All | MVP | The backbone channel for SMB support. |
| Web form and customer portal (submit, view my tickets, reply) | Zd, Fd, HS, Hb, SF, Go | MVP | Cheapest channel and the home for KB deflection. |
| Live chat widget (embeddable script, real-time) | All | MVP | Your headline feature, and the hardest engineering. |
| Async messaging (one persistent conversation across sessions and devices) | Zd, Ic, Fd, Fr, Go | V1 | MVP chat persists as a ticket; cross-device continuity needs identity and push. |
| WhatsApp Business | Zd, Fd, Ic, Go, Fr, Hb, SF | V1 | Highest-demand social channel globally; Meta approval takes weeks. |
| Messenger and Instagram DMs | Zd, Fd, Ic, Go, Fr, Hb | Later | Same pattern as WhatsApp once the channel adapter exists. |
| SMS | Zd, Fd, Go, Fr, SF | Later | Paid per message, low value for a demo. |
| Voice and contact centre | Zd, Fd, Ic, SF (Fr via partners) | Won't | Separate product; telephony costs and regulation. |
| Multi-brand (several widgets and help centres per tenant) | Zd, Fd, HS, Ic | Later | Add `brand_id` later; not needed for SMBs with one brand. |

### 2. Ticketing core

| Feature | Who has it | Tag | Why |
| --- | --- | --- | --- |
| Ticket: status (new, open, pending, on-hold, solved, closed), priority, type, assignee, group, tags | All (Zd model) | MVP | Mirrors Zendesk so triggers and views map one to one. |
| Public replies and internal notes | All | MVP | Core. |
| @mentions in internal notes with notification | All | MVP | Low cost, high daily value. |
| CCs on tickets (email CCs preserved) | Zd, Fd, Fr, HS | MVP | Email threading breaks without it. |
| Followers (agents watching a ticket) | Zd, Fd | V1 | Nice to have. |
| Attachments with size limits and malware scan | All | MVP | Security insists on scanning from day one. |
| Ticket event log (every field change as an immutable event, like Zendesk audits) | Zd, SF | MVP | Drives triggers, webhooks, SLA timers, history and audit. Non-negotiable. |
| Collision detection (who is viewing or typing) | Zd, Fd, HS, Fr, Go | MVP | Free once the realtime layer exists. |
| Bulk update | All | MVP | Admins expect it. |
| Suspended and spam queue for inbound email | Zd, Fd, HS | MVP | Public inbound email gets spam on day one. |
| Merge tickets | Zd, Fd, HS, Fr | V1 | Useful, tricky with event history. |
| Custom ticket statuses (mapped to a fixed status category) | Zd, Fd, Hb | MVP | Store `status_category` now so this is additive. |
| Problem and incident linking | Zd, Fd | V1 | Matters more for SaaS tenants. |
| CSAT survey after solve (good or bad plus comment) | All | V1 | Easy via an automation, but reporting is V1 anyway. |
| Side conversations (email a third party from a ticket) | Zd, Fr | Later | Niche for SMBs. |

### 3. Agent workspace

| Feature | Who has it | Tag | Why |
| --- | --- | --- | --- |
| Ticket list driven by views, with sort and quick filters | All | MVP | Core. |
| Ticket detail: conversation, properties panel, requester and org sidebar with past tickets | All | MVP | Core. |
| Rich-text composer with macros, KB article insert and attachments | All | MVP | Core. |
| Agent presence (online, away, offline) and chat capacity | Zd, Fd, Ic, Go | MVP | Chat routing depends on it. |
| In-app and browser notifications | All | MVP | Chat is useless without them. |
| Keyboard shortcuts and command palette | Zd, Fr, HS, Ic | V1 | Polish. |
| External customer context (Shopify orders, Stripe subscriptions) | Go, Zd, Ic, Fd | V1 | First integration to promote if ecommerce tenants matter. |
| Native mobile apps | Most | Won't | Responsive web, PWA later. |

### 4. Admin model and automation

| Feature | Who has it | Tag | Why |
| --- | --- | --- | --- |
| Fixed roles: end user, agent, admin, owner | Zd, Fd | MVP | Enough for 2 to 25 agents. |
| Custom roles and granular permissions | Zd, Fd, SF | V1 | Design permissions as named capabilities now so roles are just bundles. |
| Groups and group membership | Zd, Fd | MVP | Routing and views depend on them. |
| Organisations with email-domain mapping | Zd, Fd, Hb | MVP | B2B tenants need it. |
| Custom ticket fields (text, multiline, dropdown, multi-select, checkbox, number, date, regex) | Zd, Fd, Hb, SF | MVP | Core Zendesk model. |
| Multiple ticket forms and conditional fields | Zd, Fd | V1 | MVP ships one default form. |
| Custom user and organisation fields | Zd, Fd | V1 | Same engine as ticket fields; reuse later. |
| Views (shared and personal, all/any conditions, columns, sort) | Zd, Fd | MVP | Core. |
| Macros (set fields, add comment with placeholders, add tags) | Zd, Fd, HS, Fr | MVP | Core. |
| Triggers (on ticket create or update, all/any conditions, ordered, actions incl. notify, set field, webhook, Slack) | Zd, Fd, HS, Fr, Go | MVP | The heart of Zendesk. |
| Automations (hourly, time-based conditions such as pending for 72 hours) | Zd, Fd | MVP | Same rule engine, different evaluator. |
| Placeholders (safe Liquid subset) | Zd | MVP | Needed by macros, triggers and notifications. |
| Chat routing to available agents by capacity, with queue position | Zd, Fd, Ic, Go | MVP | Required for chat. |
| Round-robin assignment for email tickets | Fd, HS, Fr, Go, Zd | V1 | Triggers can assign to groups at MVP. |
| Skills-based routing | Zd, Fd, SF | Later | Overkill under 25 agents. |
| Natural-language workflow builder (AI writes triggers) | Zd, Fd | Later | Impressive, but needs a stable rule engine first. |
| Sandbox environment | Zd | Won't | Enterprise only. |

### 5. SLAs and business hours

| Feature | Who has it | Tag | Why |
| --- | --- | --- | --- |
| One business-hours schedule per tenant, with holidays and timezone | All | MVP | SLAs are meaningless without it; tenants are global. |
| One SLA policy: first reply, next reply and resolution targets by priority, in business hours | Zd, Fd, HS, Fr, Hb | MVP | You chose this. |
| SLA breach indicators in views and breach events for triggers | Zd, Fd | MVP | Makes the SLA visible and actionable. |
| Multiple SLA policies with conditions, multiple schedules | Zd, Fd | V1 | Data model allows it from day one. |
| Internal OLAs per group | Zd | Later | Enterprise need. |

### 6. Identity and access

| Feature | Who has it | Tag | Why |
| --- | --- | --- | --- |
| Email and password sign-up and login, email verification, password reset | All | MVP | Your chosen primary auth. |
| TOTP 2FA, enforced for agents and admins | All | MVP | Agents hold everyone's data. |
| Customers link Google or Apple from Security settings, then sign in with either | Zd, Fd, HS, Hb | MVP | Your choice. Re-auth before linking, never overwrites email. |
| Active sessions list with revoke | Zd, Fr | MVP | Lives on the same Security page. |
| Anonymous chat visitors | All | MVP | Most chat starts anonymous. |
| Verified chat identity (host site signs the user ID with a tenant secret) | Ic, Zd | MVP | Without it anyone can read a logged-in customer's chat history. |
| Agent SSO with Google Workspace and Microsoft | All | V1 | Most-asked SMB request after launch. |
| SAML SSO and SCIM provisioning | Zd, Fr, SF, Ic | Later | Mid-market need. |

### 7. Knowledge base and self-service

| Feature | Who has it | Tag | Why |
| --- | --- | --- | --- |
| Categories, sections and articles; public and agent-only visibility | Zd, Fd, HS, Ic, Hb | MVP | Zendesk Guide structure. |
| Markdown editor with preview and image upload | Zd, Fd, HS, Ic | MVP | No WYSIWYG; keeps scope down. |
| Article versioning: revision history, diff, restore | Zd, Fd | MVP | You asked for it. Scoped to history and restore. |
| Multiple languages: human-written translation per article, locale fallback, hreflang | Zd, Fd, HS, Ic | MVP | You asked for it. No machine translation. |
| Full-text search per language (Postgres) | All | MVP | No external search engine needed at SMB scale. |
| Article suggestions on the web form | Zd, Fd, HS | MVP | Deflection; same search API. |
| "Was this helpful?" feedback | All | MVP | Cheap, feeds KB-gap reporting later. |
| Server-rendered public help centre with sitemap | Zd, HS, Ic | MVP | SEO is the point of a public KB. |
| Draft, review and approve workflow | Zd | V1 | Needs roles beyond MVP. |
| Article suggestions inside the chat widget | Zd, Ic, HS | V1 | Ships with the AI agent. |
| Machine translation of articles | Ic, Zd | V1 | Uses the LLM gateway. |
| Custom help-centre domain | Zd, HS, Fd | V1 | Needs certificate automation. |
| Full theming | Zd, HS | Later | Basic logo and colours only at MVP. |
| Community forums | Zd, Fd, SF | Won't | Different product. |

### 8. AI

| Feature | Who has it | Tag | Why |
| --- | --- | --- | --- |
| LLM gateway: provider-agnostic (Ollama locally, Claude API for demos), prompt and response logging, PII redaction, per-tenant token budget, kill switch | n/a (internal) | MVP | Every AI feature goes through it; makes V1 safe. |
| Reply drafts grounded in KB articles and the ticket thread, with sources cited | Zd, Fd, Ic, HS, Fr, Hb, SF | MVP | Table stakes in 2026. Agent edits before sending. |
| Thread summary on demand | Zd, Fd, HS, Fr, SF | MVP | Cheap, very visible. |
| Suggested intent tags, priority and sentiment on new tickets, usable as trigger conditions | Zd, Fd, HS, Fr | MVP | Suggestions only; an admin chooses whether a trigger acts on them. |
| Rewrite, tone, grammar and translate for the agent's draft | Zd, HS, Fr | V1 | Easy on the gateway; not core. |
| Translate incoming customer messages | Fr, Zd, Ic | V1 | Matters for global tenants. |
| Customer-facing AI agent: answers from KB in chat and email, hands off to a human | Zd, Ic, Fd, Go, HS, Fr, Hb, SF | V1 | First V1 epic. Needs evals, disclosure and guardrails first. |
| MCP server so external AI tools can read tickets and KB | Zd, HS, Fd | V1 | Small, and a strong portfolio story. |
| KB-gap detection from unanswered questions | Zd, Ic | V1 | Needs the AI agent's data. |
| AI agent actions (refunds, order lookups, Procedures-style workflows) | Zd, Ic, Go, Hb | Later | Needs integrations and approval controls. |
| Automatic QA scoring of every conversation | Zd, Fr | Later | Needs volume to be meaningful. |
| Inferred CSAT without surveys | Fr, Ic | Later | Same. |
| Shopping assistant and sales agent | Go, Hb | Won't | Not a helpdesk problem. |
| Voice AI | Ic, Zd, SF | Won't | No voice channel. |

### 9. Live chat

| Feature | Who has it | Tag | Why |
| --- | --- | --- | --- |
| One-script-tag widget, isolated in Shadow DOM, under 60 KB gzipped | All | MVP | Must not break or slow host sites. |
| Pre-chat form (name, email, question) | All | MVP | Creates the requester. |
| Typing indicators and seen receipts | All | MVP | Expected. |
| Files and images in chat | All | MVP | Same attachment pipeline. |
| Resume after reload or network drop, with message ordering and no duplicates | All | MVP | The real engineering test. |
| Offline mode turns the chat into an email ticket | All | MVP | No agents online is the common case for SMBs. |
| Transfer to another agent or group | All | MVP | Expected. |
| Basic widget styling (colour, position, greeting, logo) | All | MVP | Tenants need it to look like theirs. |
| Transcript emailed to customer | Zd, Fd | V1 | Low effort; not core. |
| Rich messages (buttons, quick replies, cards) | Ic, Zd, Go | V1 | Comes with the AI agent. |
| Proactive messages based on page or behaviour | Ic, Zd, Fd, Go | Later | Marketing feature. |
| Co-browsing and screen share | SF | Won't | Separate product. |

### 10. Reporting

| Feature | Who has it | Tag | Why |
| --- | --- | --- | --- |
| Dashboard: volume, first reply time, resolution time, SLA attainment, backlog by status and group, date range | All | MVP | Proves the event model works. |
| CSV export of tickets | All | MVP | Also supports data portability. |
| Live chat dashboard (queue length, wait time, agents online) | Zd, Fd, Ic | MVP | Useful once volume exists. |
| Agent performance and CSAT reports | All | V1 | Follows CSAT. |
| Topic clustering of contact reasons | SF, Fr, HS, Zd | Later | Needs volume. |
| Custom report builder | Zd, Hb, SF | Later | Big build; export to a BI tool instead. |

### 11. Integrations and API

| Feature | Who has it | Tag | Why |
| --- | --- | --- | --- |
| Outbound webhooks: HMAC-signed, retries with backoff, delivery log | Zd, Fd, Fr, HS | MVP | You chose it; proves the event model. |
| Email provider for inbound and outbound | n/a | MVP | Required for the email channel. |
| Slack notifications (new ticket, mention, SLA breach) | All | MVP | You chose it. One-way only. |
| Internal REST API, OpenAPI-first, versioned, cursor pagination | All | MVP | Every UI uses it, so it is public-ready. |
| Public API keys, rate limits and published docs | All | V1 | Opening it up is a small step once the API is solid. |
| Shopify and Stripe customer context | Go, Zd, Ic, Fd | V1 | See agent workspace. |
| Zendesk importer (users, orgs, tickets, KB via the Zendesk API) | n/a | V1 | Lowers switching cost; great portfolio demo. |
| Two-way Slack (reply from Slack) | Zd, Fr, SF | Later | Complex state sync. |
| App marketplace and third-party OAuth apps | Zd, Fd, HS, Fr | Won't | Not for a 2 to 25 agent product. |
| Custom objects | Zd, SF, Hb | Won't | Platform play, not a helpdesk need. |

### 12. Security, privacy and compliance

| Feature | Who has it | Tag | Why |
| --- | --- | --- | --- |
| Tenant isolation via Postgres RLS, with automated cross-tenant leak tests | n/a | MVP | The single biggest risk in a shared database. |
| Immutable audit log of admin, security and data-access events, exportable | Zd, Fd, SF | MVP | Needed for GDPR accountability and for debugging. |
| Data subject access: export everything about one person as JSON | Zd, HS | MVP | UK and EU GDPR Article 15, CCPA right to know. |
| Erasure: redact a person across tickets, chats, attachments and AI logs | Zd, HS | MVP | GDPR Article 17. Hard to retrofit. |
| Tenant-wide retention period (auto-delete closed tickets after N months) | Zd, Fd | MVP | Storage limitation. One setting only. |
| Automatic redaction of card numbers in messages | Zd | V1 | Gateway already redacts for AI. |
| Widget uses no non-essential cookies (no consent banner needed) | n/a | MVP | Avoids PECR and ePrivacy consent work for tenants. |
| Bot protection on forms and widget (Cloudflare Turnstile), rate limiting | n/a | MVP | Public endpoints get abused immediately. |
| WCAG 2.2 AA for agent app, portal and widget | n/a | MVP | Accessibility is a requirement, not polish. |
| DPA template, sub-processor list, privacy notice | All | Before first customer | Gate, not code. |
| IP allowlisting | Zd, Fr | Later | Mid-market. |
| Per-tenant data residency (EU or US) | Zd, Ic, Fd | Later | `region` field kept from day one. |
| SOC 2 or ISO 27001 | All | Later | Only when selling to mid-market. |

### 13. Tenant and commercial

| Feature | Who has it | Tag | Why |
| --- | --- | --- | --- |
| Self-serve signup creating a tenant and owner, plus seeded demo data | All | MVP | Reviewers need to try it in two minutes. |
| Guided onboarding checklist (connect email, install widget, invite agents) | All | V1 | Polish. |
| AI usage metering per tenant (visible in admin) | Ic, Go | V1 | Budget enforcement is already in the gateway. |
| Billing and subscriptions | All | Later | Only when going commercial. |
| White-label | Zd, Fd | Later | Agency resale. |

### 14. Zendesk pain points and best-practice plays

These come from the pluno.ai Zendesk best-practice series, the Zendesk certification cheatsheet and two Zendesk ebooks. Most plays are configurations of features already tagged MVP, so they ship as a starter pack rather than new code. The rows below are the genuinely new features.

| Feature | Pain point it fixes | Tag | Why |
| --- | --- | --- | --- |
| Starter pack seeded per tenant: Zendesk's default notification triggers (request received, public reply, solved, assigned, group assigned, reopened), escalation groups, four core views (My open, SLA at risk, Stalled 24h, Unassigned in my group), auto-close 96h after solve, pending reminder then auto-solve, pre-breach escalation, unassigned-2h alert, CSAT 24h after solve (once CSAT ships) | New admins stop at triggers and macros and never build the plays | MVP | Data, not code. Turns the rule engine into a working helpdesk in minutes. |
| End-user access modes: open, restricted (allowed domains, registration), closed (admin-created only) | B2B tenants need to limit who can raise tickets | MVP | Small, from the certification cheatsheet. |
| Organisation tags and a customer-tier field copied onto new tickets, usable in triggers | Priority set by judgement instead of customer tier | MVP | Enables the "priority from tier" play with one SLA policy. |
| Macro preview before applying | Macros have no undo, so mistakes stick | MVP | Agent sees field changes and the rendered reply first. |
| Macro owner, usage count, last used, category, JSON export and import | Macro sprawl, no export button, no owner | V1 | Quarterly macro review becomes possible. |
| Undo last macro (reverts its field changes from the event log) | No undo | V1 | Event log makes it cheap. |
| Tag management: usage counts, rename, merge | Tag sprawl and near-duplicate tags | V1 | Prerequisite for good AI tagging. |
| Rule analysis: where each tag and field is used across triggers, automations, macros, views and SLAs | Triggers silently overwrite each other's tags | V1 | Zendesk only offers this partially. |
| Dry run: test a trigger or automation against a real ticket and see what would change | Rules are hand-written and break on edge cases | V1 | Strong portfolio feature. |
| SLA match preview (which policy a ticket would get) | SLA policy order causes wrong matches | V1 | Ships with multiple SLA policies. |
| Two-way engineering tracker sync (Jira, Linear) | Escalations reach engineering without context, replies never come back | Later | Webhooks plus internal notes cover MVP. |
| QA scorecards, calibration and sampling | Manual QA covers about 5% of conversations | Later | AutoQA already Later. |

**Design rules that remove Zendesk's limits.** These are not features to tag; they are how the MVP engine is built, and each becomes an acceptance criterion in the PRD.

- Automations evaluate every 5 minutes, not hourly, and every automation fires at most once per ticket per matching state. No `reminder_sent` tag workarounds, no missed runs from "is" conditions, no 1,000-ticket cap and no pause after 14 days of inactivity.
- Trigger cascades stop after a fixed depth, and a trigger cannot re-fire on its own change. Loops are logged, not silent.
- Every change records its source (agent, trigger, automation, AI, API). Reports separate tickets solved by automation, so auto-solve never inflates the solve rate.
- Notification actions target a group by default; naming a single agent falls back to their group when they are away.
- SLA timers store pause and breach reasons per ticket, so breach reports can be audited and false breaches explained.
- View conditions are limited to indexed fields, and the editor warns on slow conditions such as free-text matches.
- Fields are preferred over tags for anything reported on; tags stay for routing and automation.

### 15. From the Zendesk Administrator Guide (2013)

The uploaded PDF is Zendesk's official *Administrator Guide* (June 2013, 518 pages), not the Vaughan book, but it covers the same admin model from the same era. It confirmed the rule engine above and added these rows.

| Feature | Where in the guide | Tag | Why |
| --- | --- | --- | --- |
| Agent ticket-access scope: all tickets, my groups' tickets, my organisation's tickets, or only assigned to me | Ch. 1 roles, Ch. 2 groups | MVP | Core to the permissions matrix; cheap with RLS policies. |
| Ticket type Task with a due date, plus "hours until due" conditions | Ch. 6 automations | MVP | One field and one condition; agents use it daily. |
| Preview matching tickets while building a view or automation | Ch. 6 automations | MVP | Same query engine as views; prevents bad rules. |
| Clone a trigger, automation, macro or view | Ch. 6 | MVP | Trivial, and it is how admins actually build rules. |
| Agent signatures: one shared, one personal | Ch. 4 | MVP | Expected on every email reply. |
| Requester language stored on the user and usable as a rule condition | Ch. 6, Ch. 11 | MVP | Global tenants route by language. |
| Email allowlist and blocklist (by address and domain) | Ch. 3, Ch. 8 | MVP | Underpins restricted access and spam control. |
| Ticket metrics as rule conditions: reopens, agent replies, assignee stations, group stations | Ch. 6 triggers | MVP | Derived from the event log for free. |
| Search across tickets, users and organisations with field operators (status:open assignee:me) | Ch. 10 | MVP | Agents live in search. Postgres full-text plus parsed operators. |
| Shared organisations: end users see all their organisation's tickets | Ch. 2 | V1 | Common B2B ask, needs portal permission work. |
| Agents reply to notification emails and the reply lands on the ticket | Ch. 4, Ch. 8 | V1 | Inbound parser already exists; agent verification needed. |
| Dynamic content: translated snippets used in macros, triggers and notifications | Ch. 11 | V1 | Global tenants need it; builds on the KB translation model. |
| Bulk CSV import of users and organisations | Ch. 2 | V1 | Onboarding helper. |
| Email commands (#status solved, #assignee) | Ch. 4 | Later | Power-user feature. |
| Agent alias (public display name) | Ch. 2 | Later | Minor. |
| Assume another user's identity | Ch. 1, Ch. 2 | Won't | Security and GDPR risk. A read-only "view as customer" preview covers the need. |

**More design rules from the guide**

- Deleting a custom field archives it; values stay on existing tickets. In Zendesk, text-field data is lost on delete and only drop-downs survive as tags.
- Fields are typed columns, not tags. Zendesk stores drop-down and checkbox values as tags; we expose a `field:value` condition instead, so tag sprawl is avoided.
- CCs respect access scope. The guide notes a CC'd agent receives every update on tickets they are not allowed to see; our notifications check access first.
- Every automation is validated to have a condition its own actions cancel, on top of the fire-once rule, so admins cannot build an endless notification loop.

## Where the roles disagree

My call is in the last column. Each is reversible at sign-off.

| Topic | Pushing for more | Pushing for less | Recommendation |
| --- | --- | --- | --- |
| Customer-facing AI agent | PM: every competitor leads with it (Fin, Zendesk AI agents, Scout, Autopilot, Breeze). | Security and QA: needs evals, AI disclosure, handoff rules and hallucination tests. | V1 first epic. Gateway, logging and evals ship in MVP so V1 is weeks, not months. |
| Knowledge base versioning and languages | You, PM: global SMBs need it. | Architect: about a quarter of the MVP build. | MVP, scoped to history with restore and human translations. First cut if the timeline slips. |
| Retention, erasure and access export in MVP | Security: hard to retrofit, legally required. | PM: invisible in a demo. | MVP. Erasure touching every table is far cheaper to design in than to bolt on. |
| Chat identity verification | Security: otherwise chat history can be read by anyone who guesses an ID. | Frontend: extra setup for tenants. | MVP, optional per tenant but on by default for logged-in visitors. |
| Malware scanning of attachments | Security: MVP. | DevOps: ClamAV is memory-hungry on a Mac mini. | MVP, scanning asynchronously; files stay quarantined until clean. |
| Merge tickets | QA: support teams hit duplicates on day one. | Architect: merge rewrites event history. | V1. Use "close as duplicate with link" in MVP. |
| Custom roles | Security: least privilege. | PM: SMBs rarely need them. | V1, but permissions are capability-based in code from day one. |
| Hosting on the Mac mini | You: free. | Security and DevOps: no real personal data there. | Agreed: demo data only; EU cloud is a signed gate before the first real customer. |

## What has changed since the book, and what to sign off

The 2013 Zendesk Administrator Guide's admin model (roles, groups, organisations, custom fields, views, macros, triggers, automations, targets, placeholders, Liquid) still holds and is what this map mirrors. These parts of the guide are out of date:

- **Zendesk Classic UI** and the Manage menu: replaced by the Agent Workspace and Admin Center.
- **Chat, Feedback Tab and Twitter "twickets"**: replaced by Messaging, the Web Widget and social messaging. Get Satisfaction and Yammer integrations are gone. Our MVP chat is session-based, with async messaging in V1.
- **Forums as the knowledge base**: replaced by Guide (Help Center) with categories, sections, articles, translations and permission-based visibility.
- **SLA service targets**: the guide's targets were priority-only and its "fulfilment target" setting had no effect. Today's SLA policies measure first reply, next reply and resolution in business hours. We follow the modern model.
- **Hourly automations run in batches at the top of the hour**, only on tickets updated in the last 30 days. Still broadly true, and the reason for our 5-minute fire-once design rule.
- **On-hold as an optional status**: now standard, and custom statuses map to fixed categories. We store the category now.
- **Targets (email, URL, Yammer, Twitter)**: replaced by webhooks. We use signed webhooks.
- **Multi-brand via hub-and-spoke ticket sharing**: replaced by native multibrand.
- **Reports and GoodData Advanced Analytics**: replaced by Explore.
- **Not in the guide at all**: ticket forms with conditional fields, omnichannel routing, custom ticket statuses, and every AI feature.

**Cut order if the MVP slips past 12 weeks**

1. Knowledge base languages (keep English plus the translation-ready data model)
2. Knowledge base versioning (keep `updated_at` only)
3. Slack notifications
4. AI sentiment and priority suggestions (keep drafts and summaries)
5. Collision detection

**To sign off**

- [x] The MVP, V1, Later and Won't tags as shown, or tell me which rows to move
- [x] The recommendations in the disagreement table
- [x] The cut order above
- [x] Section 14 (pain points and plays): the new rows and the design rules

## Sources

Checked on 6 December 2026.

- [Zendesk Relate 2026 announcements](https://www.zendesk.co.uk/blog/zendesk-insights/innovation/relate-2026--evolving-the-resolution-platform-for-the-autonomous/)
- [Zendesk API reference](https://developer.zendesk.com/api-reference/introduction/introduction/)
- [Intercom Fin and Copilot overview and pricing](https://myaskai.com/blog/intercom-fin-ai-agent-complete-guide-2026) (third-party summary)
- [Freshworks September 2026 product update](https://www.freshworks.com/theworks/company-news/september-2026-freshworks-innovation-update/) and [Freddy AI for ticketing](https://support.freshdesk.com/support/solutions/articles/50000010359-overview-of-freddy-ai-for-ticketing)
- [Gorgias AI Agent 2.0](https://eesel.ai/blog/gorgias-ai-agent-2-0-what-changed-in-2026) (third-party summary)
- [Help Scout AI features](https://www.helpscout.com/ai-features/)
- [Front AI guide 2026](https://myaskai.com/blog/front-ai-complete-guide-2026) (third-party summary)
- [HubSpot Breeze Customer Agent expansion](https://www.hubspot.com/company-news/customer-agent-expansion)
- [Salesforce Service Cloud Fall 2026 releases](https://www.salesforce.com/blog/service-cloud-fall-2026-releases/)
- [Zendesk best practices](https://pluno.ai/blog/zendesk-best-practices), [automation guide](https://pluno.ai/blog/zendesk-automation-guide-2026), [macros](https://pluno.ai/blog/zendesk-macros), [auto-tagging](https://pluno.ai/blog/zendesk-auto-tagging-complete-guide), [Slack integration](https://pluno.ai/blog/zendesk-slack-integration-2026-guide), [QA](https://pluno.ai/blog/zendesk-qa) (pluno.ai, a vendor blog)
- [Zendesk Support certification cheatsheet](https://8980050.fs1.hubspotusercontent-na1.net/hubfs/8980050/eBook%20PDFs/The%20ultimate%20Zendesk%20Support%20Certification%20cheatsheet%20V2.pdf)
- [Zendesk agent experience ebook](https://web-assets.zendesk.com/zendesk/pages/blog/customer-service/support/secret-better-cx-improved-agent-experience/Zendesk_Agent_Experience_Ebook_D1.pdf) and [Zendesk Suite ebook](https://zen-marketing-assets.s3.us-west-2.amazonaws.com/+Zendesk-Suite-ebook.pdf)

Competitor coverage for long-standing helpdesk features (views, macros, SLAs and similar) comes from general product knowledge, not a fresh check of each vendor.
