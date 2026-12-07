# Stage 1 discovery answers

Recorded 6 Dec 2026. These are the decisions the feature map and PRD are built on. Change them only
through a new decision in the project, then update this file in a PR.

## Product

| Question | Decision |
| --- | --- |
| Purpose | Portfolio piece built so it could go commercial later. No billing or paid onboarding at MVP. |
| Target customers | Global SMBs with 2 to 25 agents (ecommerce, SaaS, agencies). UK GDPR, EU GDPR and CCPA-style rights apply. |
| Timeline | MVP in 8 to 12 weeks. Frequent human approval gates are acceptable. |
| UI languages | English only at launch, every string externalised (i18n-ready). |

## Scope at MVP

| Area | Decision |
| --- | --- |
| Channels | Web form + customer portal, live chat widget, email in and out. Social, voice and public API are V1 or later. |
| Admin and automation | Core Zendesk model: groups, custom fields, views, macros, triggers, time-based automations, one SLA policy. |
| Knowledge base | Articles, categories, search, suggestions on the web form, plus article versioning (revision history and restore) and multiple languages (human-written translations, no machine translation). |
| AI | Agent assist only: reply drafts, summaries, suggested tags, priority and sentiment, always human in the loop. A customer-facing AI agent is the first V1 epic, so the architecture allows for it now. |
| Integrations | HMAC-signed outbound webhooks, an email provider, Slack notifications, Sign in with Google and Sign in with Apple. |

## Identity

- Sign-up and login are email + password only.
- Google and Apple are not sign-up buttons. End customers link them afterwards from a Security settings page, then can use them to sign in.
- Social linking is for end customers only. Agents and admins use password + TOTP 2FA. Agent SSO is V1.

## Architecture and hosting

| Area | Decision |
| --- | --- |
| Tenancy | Multi-tenant, shared database, `tenant_id` on every row, enforced with Postgres row-level security. |
| Data residency | One EU region for all tenants, with a `region` field on the tenant for later. |
| Stack | TypeScript end to end: Next.js, Fastify API, BullMQ workers, Postgres + RLS, Drizzle, Redis, Socket.IO. |
| Hosting now | Free: Docker on a Mac mini M4 for development and a public demo through Cloudflare Tunnel, with synthetic demo data only. |
| Hosting later | Managed PaaS in an EU region (Render or Fly.io), Dockerised, before any real customer data (gate G4). AWS migration is a V1 epic. |
| Unavoidable costs | A domain name and Apple Developer membership (for Sign in with Apple). |

## Sources used instead of the Vaughan book

*Practical Zendesk Administration* was not available. The admin model draws on Zendesk's official
Administrator Guide (June 2013), current Zendesk documentation and API reference, the pluno.ai Zendesk
best-practice series, the Zendesk certification cheatsheet, and the Zendesk agent-experience and Suite
ebooks. Competitors reviewed: Zendesk, Freshdesk, Intercom, Gorgias, Help Scout, Front, HubSpot Service
Hub and Salesforce Service Cloud. See `docs/prd/feature-map.md` for the full list of sources.
