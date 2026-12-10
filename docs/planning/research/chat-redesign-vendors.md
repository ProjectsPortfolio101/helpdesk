# How seven helpdesk and chat vendors treat live chat as conversations: nine questions
Brief: 10 Dec 2026 · Pages read 10 Dec 2026 · Vendors: LiveChat/HelpDesk, Intercom, Zendesk, Freshdesk (Omni/Freshchat), HubSpot, Crisp, Help Scout · Web calls: 43 (the brief set no ceiling; my default is about 35, so I overspent by about 8; see Method notes)

How to read this. Every table has one row per vendor. "Source" gives a link and the page's own date; every page was read on 10 Dec 2026. Source numbers (S1, S2...) point to the list at the end, which also says how each page was read. "Read" means fetched and summarised by a small reader model, not seen by me in a browser. "Search summary" means I only saw the search engine's summary of the page: treat those as leads, and I have marked them Low. "Internal" means my own earlier research on disk (`chat-models.md`, `compare-0013-anonymous.md`), written earlier today; it was not re-fetched unless stated. "Unknown" means I did not find it, not that it does not exist. [I] marks my inference.

Confidence: High = two independent current sources, one of them the vendor's own docs. Medium = one current vendor page, read. Low = old page (over 24 months), a search summary only, or community. I rarely give High, because with 43 calls across 63 vendor-and-question cells most facts rest on one page.

## Summary

The market is split three ways on whether a chat is its own object, and the split does not support one easy reading of the brief. 3 of 7 vendors keep chat as its own object and let an agent make a ticket by hand or by rule (Intercom, LiveChat with HelpDesk, HubSpot's older inbox). 3 of 7 make the ticket the working object for chat (Zendesk, Freshdesk Omni, HubSpot Help Desk; HubSpot is in both groups because it sells both). 2 of 7 have no ticket object for chat at all, and the conversation is the record (Crisp; Help Scout, which creates a conversation only when the chat ends). Mohsin's design (conversation, convert by hand, create or find the customer) matches Intercom and LiveChat/HelpDesk most closely. The weak points in the brief's picture: a separate chat tab and inbox is the minority design (clear only in LiveChat/HelpDesk, which are two apps, and in HubSpot's inbox versus Help Desk; 5 of 7 put chat and email or tickets in one inbox), and I found no vendor that documents a way to count a case once across chat and tickets. Confidence: Medium on the split (one current vendor page per vendor), Low on details such as what carries over into a ticket, which most vendors do not document. Evidence is thinnest on Q3 (home page across products: not found for any vendor), Q6 (SLAs on chat), Q7 (combined figures) and Q8 (erasure of chat data).

---

## Q1. Conversation to ticket

| Vendor (product) | What they do | Source (page date) | Confidence |
|---|---|---|---|
| LiveChat with HelpDesk (Text, Inc.) | Two products. Chat lives in LiveChat; tickets in HelpDesk. By hand: the integration lets an agent "create tickets during a chat", and a list of incoming chats can be converted to tickets. Automatic creation is not described on the page I read (a workflow can do it, per a search summary only). LiveChat's own built-in Tickets feature was closed to new customers on 1 Jun 2023 and sunset in Jan 2025, so HelpDesk is the only route for new accounts. Carry-over (transcript, attachments, tags, assignee), several tickets per chat, and the link between them: not stated on the page. A HelpDesk article snippet says the transcript is included. In the API a chat is its own object (chat, thread, event) and webhooks exist. | [S1](https://www.helpdesk.com/help/livechat-integration-manage-tickets-and-chats-in-one-application/) (9 Dec 2024, ageing), [S2](https://www.livechat.com/help/support-tickets-in-livechat/) (27 Jul 2026), [S3](https://platform.text.com/docs/messaging) (undated) | Medium on "by hand, two products"; Low on carry-over |
| Intercom | Conversation is the default object. An agent (or a workflow) can convert it into a ticket in one click; a ticket cannot be turned back into a conversation (internal, from Intercom's "Tickets explained" and a staff reply). In the API the conversation has no ticket field; tickets appear only in `linked_objects`, each typed ticket or conversation, so the two stay linked. More than one ticket per conversation, and what carries over: unknown. | [S20](https://developers.intercom.com/docs/references/rest-api/api.intercom.io/conversations/conversation) (undated), internal I1 | Medium |
| Zendesk (Messaging) | Two layers: a messaging conversation on the Sunshine Conversations platform, and a Support ticket. A ticket is created when the customer asks for a live agent after an AI agent hands off; AI-only chats get an "AI agent ticket" (internal). Each messaging session ends in its own ticket (internal). Carry-over and several tickets per conversation: unknown. | Internal I1, I2 (official pages read earlier today); not re-fetched | Medium |
| Freshdesk (Omni 2025; older Freshchat) | Omni: a chat is a ticket (internal). The web chat article (27 Nov 2026) still talks of a returning chat being "a new conversation" after a "threading interval", so the word survives inside the ticket model. Older Freshchat: an agent clicks "Resolve and create ticket", and an admin can make it mandatory (internal). When in the chat the Omni ticket is made: not stated ([?], two pages). | [S30](https://support.freshdesk.com/support/solutions/articles/50000011769-overview-of-web-chat-channel) (27 Nov 2026), internal I1 | Medium |
| HubSpot (inbox; Help Desk) | Inbox: a conversation thread; a ticket is optional (an admin rule or an agent clicks "Create ticket"). Help Desk: tickets are created by default from connected channels, but "not automatically created from rule-based chatbots". A ticket can hold several conversations (shown as tabs); the reverse, several tickets from one conversation, is not addressed. Conversations are their own object in the API (a Conversations API with threads exists; search summary). | [S32](https://knowledge.hubspot.com/help-desk/create-respond-to-tickets-in-help-desk) (28 Oct 2026), internal I1 | Medium |
| Crisp | No chat-to-ticket conversion found (searched Inbox guide, Ticket Center page, search on the Plus plan). On the Plus plan a customer portal ("Ticket Center") lets customers open requests, and these "appear as regular conversations" in the inbox, with the chosen category stored as conversation data. So a ticket is a conversation with a label. A conversation is the API object (the session id is the conversation id; webhook for state changes: search summary). | [S17](https://help.crisp.chat/en/article/how-to-setup-the-ticket-center-plugin-bncsbh/) (1 Nov 2026), [S16](https://help.crisp.chat/en/article/getting-started-with-the-crisp-inbox-opv83/) (27 Nov 2026) | Medium (the "no conversion" is absence, not proof) |
| Help Scout | Automatic and one-way: the chat is not a record while live. "Help Scout creates a conversation only when the chat ends"; it holds the full transcript and any internal notes, appears in the inbox unassigned unless the agent picks an assignee in the end-chat window, and the transcript collapses into one thread attributed to the customer. Attachments and tags: not mentioned. No separate ticket object. | [S10](https://docs.helpscout.com/article/1228-end-a-live-chat) (14 Aug 2024, ageing), [S11](https://developer.helpscout.com/chat/) (undated) | Medium |

What the market does. Three designs. Convert on demand with a link kept (Intercom; LiveChat and HelpDesk, link not documented). Ticket is the working object from the start (Zendesk, Freshdesk Omni, HubSpot Help Desk). No ticket: the conversation is the record (Crisp, Help Scout). The word "ticket" also hides different timing: Help Scout makes its record at the end of the chat, Zendesk when a human is asked for. [I] For a 2 to 25 agent product, the by-hand route is documented best in Intercom's API (the `linked_objects` field is the only hard evidence of a kept link).

Gaps. What carries over into a ticket is documented by no vendor except Help Scout (transcript and notes). Several tickets from one conversation: not confirmed for any vendor. A hands-on check in a trial account would settle carry-over for LiveChat/HelpDesk and Intercom.

---

## Q2. Visitor to customer

| Vendor | What they do | Source (page date) | Confidence |
|---|---|---|---|
| LiveChat with HelpDesk | A pre-chat survey can ask name and email (each field type once per form; the chat can also start with no form). The agent's "Customer details" panel shows visit count, chat count and last visit; "View all chats" lists earlier chats with the same customer. An automatic merge of duplicate customers: not found. Returning customers are routed back to their previous agent (S4). | [S9](https://www.livechat.com/help/chat-surveys/) (search summary), [S4](https://www.livechat.com/help/understanding-chat-routing/) (12 Sep 2023, old) | Low |
| Intercom | Anonymous visitor becomes a "lead" once they start a conversation (random display name such as "Blue Cloud from New York"), then a "user" on login. A lead can be merged into a user from the conversation's Details panel and the inbox then shows earlier conversations. An "Ask for contact details" automation asks for email and/or phone. Deleting a contact deletes their conversations. | [S21](https://www.intercom.com/help/en/articles/8838326-conversations-faqs) ("updated this week"), [S25](https://www.intercom.com/help/en/articles/732436-share-your-expected-response-time) (search summary), internal I1 | Medium |
| Zendesk | Messaging user created at first sight, "unauthenticated"; a Support user is created or linked only when a ticket is made. Typed email: with unverified emails allowed (older accounts), a Zendesk employee confirmed in Apr 2025 that the email is linked to the conversation automatically with no verification; new accounts default to verified identities only. Merge: automatic on sign-in; agents can merge Support users by hand, "can't be undone" (all internal, official pages read earlier). Pre-chat forms are not on the Support-only plan (S26). | Internal I2; [S26](https://www.zendesk.co.uk/pricing/) | Medium |
| Freshdesk (Omni) | Pre-chat forms exist in Omni only ("email, order number, or custom fields"). Anonymous visitors get a system-generated name and a "Visitor" tag (internal, search summary then). Matching or merging an existing customer: unknown. | [S30](https://support.freshdesk.com/support/solutions/articles/50000011769-overview-of-web-chat-channel) (27 Nov 2026), internal I1 | Low to Medium |
| HubSpot | No contact record while anonymous: "Unknown visitor", tied to a cookie. A contact is created when the visitor answers the email prompt or an agent clicks "Add contact"; if the email matches an existing contact the agent can click Save to link. Signed visitor-identification token (Professional or Enterprise) attributes the chat to a known contact. Contacts are merged by hand with "Merge records" permission; unmerge not confirmed. | Internal I2 (official pages read earlier) | Medium |
| Crisp | Contact profile per visitor. Crisp says it does not merge chat sessions when a visitor types their email after the first message; passing a signed token without resetting the session would merge two people's sessions. Imports and the Salesforce link match by email. A manual merge of two profiles: not found. | [S19](https://docs.crisp.chat/guides/chatbox-sdks/web-sdk/session-continuity/) (search summary) | Low |
| Help Scout | Beacon chat asks for the visitor's email by default ("Real quick, what's your email address?"); a site that calls `identify` with name and email skips the question and creates or updates the customer profile by email. The conversation made at chat end is attached to that customer. Re-matching a chat started before `identify`: unknown. | [S15](https://developer.helpscout.com/beacon-2/web/javascript-api/) (search summary; page about 1,365 days old) | Low |

What the market does. Pre-chat form, bot question or agent: all are used. Matching by typed email is the common route; only Zendesk and HubSpot document what happens when the typed email is not verified (Zendesk auto-links on older accounts; HubSpot makes the agent click Save). Earlier anonymous chats: Intercom moves them to the user on merge; Crisp warns against merging after the first message; the others are not documented.

Gaps. Nothing found on what happens to a visitor's earlier chats for LiveChat, Freshdesk, Help Scout. No vendor documents testing for takeover by a typed email other than Zendesk's staff answer. Re-check Help Scout and LiveChat on their current docs (both sources are old or snippets).

---

## Q3. Inbox and navigation

| Vendor | What they do | Source (page date) | Confidence |
|---|---|---|---|
| LiveChat with HelpDesk | Separate apps: chats in the LiveChat Agent app ("Chats" section), tickets in HelpDesk. Inside HelpDesk the integration shows a list of incoming LiveChat chats that can be converted to tickets. A home page across the two: unknown. | [S1](https://www.helpdesk.com/help/livechat-integration-manage-tickets-and-chats-in-one-application/) (9 Dec 2024) | Medium |
| Intercom | One shared inbox; the Essential plan sells "shared inbox and ticketing". Tickets and conversations are two object types in it, with separate assignment limits (S23). Home page across products: unknown. | [S22](https://www.intercom.com/pricing) (undated), [S23](https://www.intercom.com/help/en/articles/12960865-inbox-assignment-limits) (search summary) | Medium |
| Zendesk | One workspace; messaging chats are tickets and use ticket views, triggers and omnichannel routing (internal). An "Agent Home" page exists (title seen in a search result only). | Internal I1 | Medium (Low for Agent Home) |
| Freshdesk (Omni) | One inbox, chat renamed to tickets after the upgrade (internal). | Internal I1 | Medium |
| HubSpot | Two places: the Conversations inbox (threads) and the Help Desk workspace (tickets, with conversations as tabs; table and split layouts). Help Desk needs Service Hub Professional or Enterprise. Cross-product home: not searched specifically. | [S32](https://knowledge.hubspot.com/help-desk/create-respond-to-tickets-in-help-desk) (28 Oct 2026), [S33](https://www.hubspot.com/pricing/service) | Medium |
| Crisp | One Inbox for live chat, email and other channels, three panes (list, thread, customer details); filters Unread, Pending, Unresolved; the page does not say whether chat and email are separate lists. | [S16](https://help.crisp.chat/en/article/getting-started-with-the-crisp-inbox-opv83/) (27 Nov 2026) | Medium |
| Help Scout | Chat is switched on per inbox (availability is set "for each chat-enabled inbox"), so chat shares an inbox with email; live chats before they end: where an agent sees them is not stated in the pages I read. | [S12](https://docs.helpscout.com/article/1236-user-availability-and-maximum-chats) (5 Dec 2026) | Low to Medium |

What the market does. 5 of 7 vendors put chat in the same inbox as email or tickets (Intercom, Zendesk, Freshdesk, Crisp, Help Scout). 2 of 7 separate them (LiveChat/HelpDesk as two apps; HubSpot's inbox versus Help Desk, though HubSpot's newer route merges them). [I] So the brief's "own tab and inbox" is the less common design among these seven.

Gaps. A home page that spans products: I did not search for it vendor by vendor. Unknown for all seven. This needs a hands-on look or a separate search round.

---

## Q4. Routing and availability

| Vendor | What they do | Source (page date) | Confidence |
|---|---|---|---|
| LiveChat with HelpDesk | Automatic assignment to agents with "Accept chats" on; manual selection (queue, first to pick up claims it); groups; returning customers go back to their previous agent. Routing rules (page by page) and chat routing sit on the Growth plan per the HelpDesk pricing page. Chat limit is set per agent (the help page gives no default; a search summary says 3 for new agents up to 6). Statuses: Accept chats / Not accepting (transfers still possible). Nobody accepting: with widget availability "Always", the chat waits as unassigned; unassigned threads archive after 10 minutes. The built-in "ticket form" appeared when all agents were away (page of 27 Jul 2026, about the sunset feature); for new accounts the HelpDesk ticket form sends messages to HelpDesk. | [S4](https://www.livechat.com/help/understanding-chat-routing/) (12 Sep 2023, old), [S2](https://www.livechat.com/help/support-tickets-in-livechat/) (27 Jul 2026), [S6](https://www.helpdesk.com/pricing/) | Medium for methods; Low for default limit |
| Intercom | Balanced (fewest open conversations, respects limits) or round robin (ignores limits) or manual; away teammates skipped; two limit layers (personal and per-inbox; inbox limits need Expert); default limit 3 on workspaces without workload management (all search summary). Round robin sits on Advanced and up (S22). Nobody online: expected-reply time, office hours, "Ask for contact details" so the reply can follow by email (search summary). | [S23](https://www.intercom.com/help/en/articles/12960865-inbox-assignment-limits), [S22](https://www.intercom.com/pricing) | Low to Medium |
| Zendesk | Omnichannel routing is a Suite Team feature; skills-based routing is Suite Professional; Suite Team gets 2 departments, Support Team none (pricing). An older internal note said skills routing is not available for messaging tickets; the pricing page and that note may disagree (not resolved). Offline behaviour for visitors: unknown. | [S26](https://www.zendesk.co.uk/pricing/), internal I1 | Medium for plan gating; Low otherwise |
| Freshdesk (Omni) | Topics (chat entry points) assigned to an agent group; in Omni an AI agent can route to an available agent in a group. Away messages (Omni only) for out-of-hours; web forms to raise a ticket when offline (both editions). Plans: intelligent routing on Pro, skill-based on Enterprise. Concurrent chat limits: unknown. | [S30](https://support.freshdesk.com/support/solutions/articles/50000011769-overview-of-web-chat-channel) (27 Nov 2026), [S31](https://www.freshworks.com/freshdesk/pricing/) | Medium |
| HubSpot | Not covered in the pages I read beyond a pricing line: "Up to 99 active chats" for live chat on Enterprise. Skill-based routing row empty on the pricing page. Assignment methods and offline behaviour: unknown. | [S33](https://www.hubspot.com/pricing/service) | Low |
| Crisp | Routing rules with assignment are listed from the Essentials plan; chat triggers from Mini. Concurrent limit, statuses, offline behaviour: unknown. | [S18](https://crisp.chat/en/pricing/) | Low |
| Help Scout | Statuses Available / Assign Only / Unavailable (custom per chat-enabled inbox). Maximum chats default 3, recommended 2 to 5, shared across inboxes; at the limit the agent turns Assign Only. Chat is offered only if someone is available; otherwise Beacon shows the "Send a Message" screen. An unaccepted chat becomes a missed chat after 5 minutes (and available agents in that inbox switch to Assign Only). The conversation for follow-up by email is still created (S10). | [S12](https://docs.helpscout.com/article/1236-user-availability-and-maximum-chats) (5 Dec 2026), [S10](https://docs.helpscout.com/article/1228-end-a-live-chat) | Medium |

What the market does. Auto-assign by load, a per-agent limit with default 3 (Intercom 3 and Help Scout 3; LiveChat recommends 3 to 6), and a status that stops new work. When nobody is online the visitor gets one of three things: a message or contact form that becomes an email conversation (Help Scout), a ticket form (LiveChat/HelpDesk, Freshdesk web forms), or an expected-reply notice plus email follow-up (Intercom).

Gaps. Crisp, HubSpot and Zendesk offline behaviour not established. LiveChat default limit: only a snippet.

---

## Q5. End and return

| Vendor | What they do | Source (page date) | Confidence |
|---|---|---|---|
| LiveChat with HelpDesk | A chat holds threads. A thread closes after 30 minutes of inactivity (configurable) or when the chat is closed; a returning customer starts a new thread inside the same chat, and only one thread is active at a time. In "Messaging Mode" a chat stays open and customers can always preview history. An unassigned thread is archived after 10 minutes; if the visitor writes again a new chat is created. After conversion to a HelpDesk ticket: unknown. | [S3](https://platform.text.com/docs/messaging) (undated), [S4](https://www.livechat.com/help/understanding-chat-routing/) (2023) | Medium |
| Intercom | Closing and reopening on a customer reply: not covered on the FAQ page I read. Leads and visitors: history by browser cookie; logged-in users see recent history; replies to a lead who left go by email (internal, search summary). Workflow-collected chats auto-close after a timer of up to 15 minutes (search summary). | [S21](https://www.intercom.com/help/en/articles/8838326-conversations-faqs), internal I1 | Low |
| Zendesk | Persistent conversation for the customer, but "when a session ends... new widget replies start a new messaging session and, ultimately, a new ticket" (internal). AI-agent conversations expire after 72 hours of inactivity; earlier messages (last ten) are then pulled into the new ticket for context. | [S27](https://support.zendesk.com/hc/en-us/articles/7463958274586-Why-do-messaging-conversations-contain-old-and-previous-messages) (undated), internal I1 | Medium |
| Freshdesk (Omni) | A "threading interval" decides whether a returning chat is the same conversation or a new one; an email handover ends the chat ("further communication happens through email"). What else ends a chat: not defined on the page. | [S30](https://support.freshdesk.com/support/solutions/articles/50000011769-overview-of-web-chat-channel) (27 Nov 2026) | Medium |
| HubSpot | "Once a chat is ended, it cannot be reopened"; an agent can end the chat, keep the ticket open and carry on by email. Replies to a closed ticket by forwarded email follow the ticket reopening settings (reopen or a new linked ticket). | Internal I1; [S32](https://knowledge.hubspot.com/help-desk/create-respond-to-tickets-in-help-desk) (28 Oct 2026) | Medium |
| Crisp | Three states: pending, unresolved, resolved; an agent resolves from the header. Auto-resolve for inactivity exists only for the AI agent (Hugo); the AI can be set to reply if a resolved conversation is reopened. Whether a returning visitor's message reopens the same conversation: not confirmed (sources "suggest it does"; a search summary only). | [S16](https://help.crisp.chat/en/article/getting-started-with-the-crisp-inbox-opv83/), [S19](https://docs.crisp.chat/references/rest-api/v1/) (search summary) | Low |
| Help Scout | Ended by the assigned agent (only the assigned agent if assigned) or by the customer ("at any time"); no inactivity timeout documented. A chat that no one accepts is a missed chat after 5 minutes. What happens when the customer comes back, or replies to the emailed transcript: not covered on the pages I read. | [S10](https://docs.helpscout.com/article/1228-end-a-live-chat) (14 Aug 2024), [S12](https://docs.helpscout.com/article/1236-user-availability-and-maximum-chats) | Medium for ending; unknown for return |

What the market does. Ending is mostly by the agent, the visitor or an inactivity timer (LiveChat 30 minutes, Zendesk AI 72 hours, Freshdesk threading interval, which the admin sets). Return is the weak spot: 3 of 7 start a new unit on return (Zendesk new ticket, HubSpot cannot reopen an ended chat, Freshdesk after the interval); 1 of 7 continues the same chat with a new thread (LiveChat); 3 of 7 not established (Intercom, Crisp, Help Scout).

Gaps. Email reply after a chat: documented for HubSpot only. Needs a hands-on test for Intercom, Crisp and Help Scout.

---

## Q6. SLAs and rules

| Vendor | What they do | Source (page date) | Confidence |
|---|---|---|---|
| LiveChat with HelpDesk | SLAs are listed only under Enterprise on the HelpDesk pricing page. Ticketing rules (3 on Essential, 10 on Growth) and workflow rules (3 and 10) are plan-limited. Whether rules or an SLA clock apply to the chat object: unknown. | [S6](https://www.helpdesk.com/pricing/), [S5](https://www.livechat.com/pricing/) | Medium for plan gating |
| Intercom | The conversation API object carries an SLA field (`sla_applied`: name and status hit, missed, canceled or active), so SLAs apply to conversations; tickets carry SLAs too (internal; one SLA per item). SLAs are on the Expert plan; workflows from Advanced. | [S20](https://developers.intercom.com/docs/references/rest-api/api.intercom.io/conversations/conversation) (undated), [S22](https://www.intercom.com/pricing), internal I1 | Medium (API and pricing page agree, but both are undated) |
| Zendesk | SLA policies are ticket rules; to cover messaging, a policy uses the condition "Ticket / Channel / is / Messaging" (search summary of a help page). The clock is therefore on the ticket. Plan: not stated on the pricing page. | [S28](https://support.zendesk.com/hc/en-us/articles/4408829459866-Defining-SLA-policies) (search summary) | Low |
| Freshdesk (Omni) | Ticket SLAs, "multiple SLA policies" on Pro (pricing page); after Omni a chat is a ticket so the ticket carries the clock (internal). | [S31](https://www.freshworks.com/freshdesk/pricing/), internal I1 | Medium |
| HubSpot | Help Desk SLA goals "apply to help desk tickets only"; inbox SLAs exist only for older accounts and only for conversations that have a ticket (internal). Help Desk needs Professional or Enterprise. | Internal I1; [S32](https://knowledge.hubspot.com/help-desk/create-respond-to-tickets-in-help-desk) | Medium |
| Crisp | Triggers from Mini, a workflow builder from Essentials. An SLA clock on conversations: not found (the "SLA" on Enterprise is a personalised service agreement from Crisp, not a feature). | [S18](https://crisp.chat/en/pricing/) | Low |
| Help Scout | SLA policies by plan: 1 basic (Standard), 2 advanced (Plus), unlimited (Pro); workflows 150, 500, unlimited. Whether SLAs apply to chat conversations: not verified. | [S14](https://www.helpscout.com/pricing/) | Low |

What the market does. Where the chat is a ticket (Zendesk, Freshdesk, HubSpot Help Desk) the ticket carries the clock. Where chat is a conversation, Intercom is the only vendor with a documented SLA on the conversation itself. After conversion, which object keeps the clock: documented for none; HubSpot inbox says SLAs need an associated ticket. Plan gating: SLAs are on the top plan at LiveChat/HelpDesk (Enterprise) and Intercom (Expert), on Pro at Freshdesk, and in basic form from the entry plan at Help Scout (1 policy on Standard); not stated on the pricing pages of Zendesk, HubSpot or Crisp.

Gaps. After conversion, who carries the clock: unknown for all. Crisp and Help Scout SLA on chats: unknown.

---

## Q7. Reports

| Vendor | What they do | Source (page date) | Confidence |
|---|---|---|---|
| LiveChat with HelpDesk | Chat reports: total chats, missed chats ("no reply either from an agent or a bot"; transferred chats not missed), chat duration (agent time plus bot and queue time), first response time (first customer message to agent reply, campaign-started chats excluded), queue length and abandonment, waiting time, chat satisfaction. Chat duration, response times and agent activity are Business and Enterprise only. Chat and ticket metrics are reported separately; no combined figure described. | [S7](https://www.livechat.com/help/reporting-options-available-in-livechat/) (7 Oct 2026) | Medium (one current vendor page, read in full) |
| Intercom | Conversation statistics in the API: time to assignment, time to admin reply, count of reopens and assignments, first contact reply, a conversation rating. Pre-built reports on Essential. Conversations and tickets are reported separately (internal). Missed chat and chat duration as named measures: unknown. | [S20](https://developers.intercom.com/docs/references/rest-api/api.intercom.io/conversations/conversation), [S22](https://www.intercom.com/pricing) | Medium |
| Zendesk | Real-time dashboards can filter by messaging conversations and SLA status; "requester wait time" and a queue-time measure ("time messaging tickets spent in the standard queue before they were offered") exist. Because chats are tickets, they sit in ticket reports. | [S28](https://support.zendesk.com/hc/en-us/articles/9757103543194-Using-the-ticket-progress-real-time-dashboard) (search summary) | Low |
| Freshdesk (Omni) | Not found for chat; the web chat article mentions CSAT timing inconsistently (ticket resolution in one place, chat end in another). | [S30](https://support.freshdesk.com/support/solutions/articles/50000011769-overview-of-web-chat-channel) | Low |
| HubSpot | Not found for chat in the pages read. | n/a | Unknown |
| Crisp | Analytics from Essentials, advanced analytics on Plus; which measures: unknown. | [S18](https://crisp.chat/en/pricing/) | Low |
| Help Scout | A Chat report (only if a chat-enabled Beacon exists): Chat Conversations (all, including missed and third-party chat), Completed Chats, Missed Chats ("not accepted, which usually means no one was available"), Wait Time, Duration (two definitions: time connected, and chat length once accepted), Chats per Day, Response Time, Messages per Chat. No satisfaction metric defined there. Standard keeps 2 years of reports; Plus and Pro keep all time. How chat appears in Company or Overall reports: not covered. | [S13](https://docs.helpscout.com/article/1280-reports-chat) (22 May 2024, ageing), [S14](https://www.helpscout.com/pricing/) | Medium |

What the market does. Wait time, first response, duration, missed chats and satisfaction exist in the two chat-first products (LiveChat and Help Scout, the latter without satisfaction). Chat and ticket figures are kept apart in LiveChat/HelpDesk and Intercom. I found no vendor that explains how to combine chat and ticket counts without counting a case twice. Where chats are tickets (Zendesk, Freshdesk, HubSpot Help Desk) the question does not arise, but a chat-heavy queue inflates ticket volume (internal I1).

Gaps. Double counting: no vendor documentation found in 7 of 7. Zendesk, Freshdesk, HubSpot and Crisp chat measures need a deeper pass.

---

## Q8. Customer view and privacy

| Vendor | What they do | Source (page date) | Confidence |
|---|---|---|---|
| LiveChat with HelpDesk | In "Messaging Mode" customers "can always preview their chat history"; otherwise an Owner or Admin can disable history in the widget. Agent-side history: 60 days on Essential, unlimited on Growth. Transcript by email, export and erasure of chat data: not found. | [S3](https://platform.text.com/docs/messaging), [S5](https://www.livechat.com/pricing/) | Medium for widget history and 60 days; erasure unknown |
| Intercom | Customers can download a transcript, desktop Messenger only. Deleting a contact removes their conversations; recoverable for 7 days. Deleting one conversation: only by API, with an option to keep or remove its reporting data. Intercom says it does not auto-delete conversation data after two years (the two years limit reporting and export). Export: per conversation as text or PDF, bulk by API. Deletion on request: live copies in 30 days, backups 14 days later (DPA). | [S21](https://www.intercom.com/help/en/articles/8838326-conversations-faqs); [S24](https://www.intercom.com/help/en/articles/13885146-deleting-a-conversation) (search summary) | Medium |
| Zendesk | "Chat history" in the widget so visitors can see earlier conversations without logging in: Suite Team and above, not Support Team. Admins can delete a conversation and its visitor permanently in Message. A conversation turned into a ticket cannot currently be redacted; delete the ticket. AI-only conversations stay stored until the account deletes them. Cancelled accounts: messaging conversations deleted 120 days after the 90-day process begins (policy updated Jun/Jul 2026). | [S26](https://www.zendesk.co.uk/pricing/), [S29](https://support.zendesk.com/hc/en-us/articles/4408883628954-Zendesk-Service-Data-Deletion-Policy) (search summary) | Medium for history plan gate; Low for deletion |
| Freshdesk (Omni) | Widget history for returning visitors: not covered. After the Omni upgrade, chat data with no activity for 90 days is deleted (internal, upgrade article). Erasure and export: unknown. | Internal I1 | Low |
| HubSpot | Anonymous history stays in the same browser (cookie). An agent can send a copy of the chat transcript from the inbox's More menu. Deleting a thread moves it to trash for 30 days and then it is permanent, including the ticket; a permanent (GDPR) delete of a contact removes conversations, purged up to 30 days later; Super Admin only. | [S34](https://knowledge.hubspot.com/privacy-and-consent/how-do-i-perform-a-gdpr-delete-in-hubspot) (search summary), internal I2 | Medium |
| Crisp | Transcripts can be emailed automatically after a conversation goes inactive or sent and exported by an agent (search summary). Unlimited data retention listed from Mini. Customers see their requests in the Plus portal. Erasure: unknown. | [S18](https://crisp.chat/en/pricing/), [S17](https://help.crisp.chat/en/article/how-to-setup-the-ticket-center-plugin-bncsbh/) (1 Nov 2026) | Low |
| Help Scout | If "Email transcript" is on in Beacon the customer receives the transcript (private notes removed) when the chat ends; none is sent if no agent accepted. A "Recently Deleted" view exists (title only). Widget history, retention and erasure: unknown. | [S10](https://docs.helpscout.com/article/1228-end-a-live-chat) (14 Aug 2024) | Medium for transcript email |

What the market does. A transcript by email is common (Help Scout, Crisp, HubSpot, Intercom as a download); showing earlier chats inside the widget is a paid or configured feature (Zendesk Suite Team, LiveChat Messaging Mode). Retention defaults are mostly not published; where numbers exist they are plan-driven (LiveChat 60 days on Essential, Help Scout reports 2 years on Standard) or deletion windows (HubSpot trash 30 days, Intercom 7-day restore). Erasure of chat data is documented for Intercom, Zendesk and HubSpot; for the other four I found nothing.

Gaps. Default retention and admin controls for transcripts: unknown for 4 of 7. Erasure for LiveChat, Crisp, Help Scout and Freshdesk: not found. A fuller pass would read each vendor's data-processing page.

---

## Q9. Packaging and price

Prices are what each page showed on 10 Dec 2026 and no page carried a date. "$" is as shown; only Zendesk (UK site) showed pounds. Monthly billing is shown where the page gave it. The right-hand column is my arithmetic for a 6-agent team [I]; no vendor was asked for a quote.

| Vendor (plan) | Is chat in the entry plan? What a small team gets | 6 agents, per month [I] | Source |
|---|---|---|---|
| LiveChat with HelpDesk (Text) | Chat and ticketing in one price. Essential $25 per user monthly ($19 billed annually); Growth $99 ($79). Essential: 60-day history, 1 AI agent, 3 ticketing rules, 1 team, no chat routing or working hours, no chat supervision. Growth adds chat routing, working hours, supervision, unlimited history, 10 teams. SLAs, audit logs, SSO only on Enterprise (custom). The livechat.com and helpdesk.com pricing pages showed the same plans and prices, so I could not tell whether they are one subscription or two. | $150 monthly ($114 annual) on Essential | [S5](https://www.livechat.com/pricing/), [S6](https://www.helpdesk.com/pricing/) |
| Intercom | Messenger live chat, shared inbox and ticketing on Essential: $19 per seat annual for new customers (listed $29), Advanced $85, Expert $132. Round robin and workflow builder from Advanced; SLAs, SSO from Expert. Fin AI agent $0.99 per outcome on top. Minimum one full seat. | $114 annual (new-customer price), $174 at list | [S22](https://www.intercom.com/pricing) |
| Zendesk | Chat is not on the cheapest plan. Support Team £15 annual (£20 monthly) has no messaging or live chat. Suite Team £45 annual (£59 monthly) has "messaging and live chat", omnichannel routing, 2 departments and chat history; skills-based routing needs Suite Professional £89 (£115). | £354 monthly, £270 annual on Suite Team | [S26](https://www.zendesk.co.uk/pricing/) |
| Freshdesk | Web chat is on Growth, Pro and Enterprise for both Freshdesk and Omni (27 Nov 2026 page). Freshdesk (annual, USD): Growth $19, Pro $55, Enterprise $89. Omni plan prices: not found (the Omni pricing URL returned 404 and the main page showed none). Pre-chat forms and away messages are Omni only. No free plan; 14-day trial. | $114 annual on Freshdesk Growth (not Omni) | [S31](https://www.freshworks.com/freshdesk/pricing/), [S30](https://support.freshdesk.com/support/solutions/articles/50000011769-overview-of-web-chat-channel) |
| HubSpot (Service Hub) | Live chat on every tier including Free (up to 2 users, HubSpot branding). Starter from $7 to $20 per seat; Professional $90 to $100 per seat plus $1,500 one-time onboarding; Enterprise from $150 plus $3,500. Help Desk (tickets) needs Professional or Enterprise. [I] That means a small team on Free or Starter gets the inbox only, not the Help Desk workspace; I could not confirm what new Free or Starter accounts can do with tickets. | Professional $540 to $600 plus $1,500 once | [S33](https://www.hubspot.com/pricing/service), [S32](https://knowledge.hubspot.com/help-desk/create-respond-to-tickets-in-help-desk) |
| Crisp | Per workspace, not per seat. Free (2 agents), Mini $45 (4 agents), Essentials $95 (10 agents; routing rules, omnichannel inbox, workflow builder, knowledge base, analytics), Plus $295 (20+ agents; ticketing and portal, advanced analytics). The page lists $10 per extra agent but not clearly for which plans. Monthly billing, USD. | $95 on Essentials | [S18](https://crisp.chat/en/pricing/) |
| Help Scout | Per user: Standard $30 monthly ($25 annual), Plus $54 ($45), Pro $90 ($75; minimum 10 users). Free plan up to 5 users. Standard allows up to 25 users and lists "Live chat and SMS" among core features, but the page gives no per-plan chat detail. 1 basic SLA on Standard. AI agent $0.75 per resolution. | $180 monthly ($150 annual) on Standard | [S14](https://www.helpscout.com/pricing/) |

What the market does. Chat is part of the base product (not a separately priced module) in 5 of 7: LiveChat/HelpDesk, Intercom, Crisp, Freshdesk and HubSpot. Zendesk gates it behind the Suite plans; Help Scout appears to include it on every paid plan but the page is unclear. The gates that matter for a 6-agent team are routing, SLAs, chat history and ticketing: LiveChat Growth, Intercom Advanced/Expert, Zendesk Suite Professional for skills routing, Crisp Essentials and Plus, HubSpot Professional.

Gaps. Freshdesk Omni prices, HubSpot Help Desk seat rules for Free and Starter, Help Scout chat by plan, and what the 25-agent end costs (only Crisp and Help Scout state agent ranges; the others scale per seat). A human could read the HubSpot product catalogue and the Freshdesk Omni page in a browser.

---

## Evidence against the brief's design (what I looked for)

Brief's design: chat as its own conversation object, ticket by hand, own tab and inbox, one home page.
- Chat as own object: supported by 4 of 7 (Intercom, LiveChat chat/thread, Crisp, Help Scout), plus HubSpot's inbox. Against: Zendesk, Freshdesk Omni and HubSpot Help Desk make it a ticket.
- Ticket by hand: supported by Intercom (documented) and LiveChat/HelpDesk. Help Scout does the opposite (every chat becomes an inbox conversation when it ends); Crisp has no conversion.
- Own tab or inbox: supported by 2 of 7; 5 of 7 share one inbox.
- Home page across products: nothing found for any vendor (not specifically searched; unknown, not "absent").
- A counter-example worth a look: Help Scout, where the live chat is a short-lived session and only the finished chat becomes a record.

## Unresolved items worth a human look

1. HubSpot product catalogue: which tiers include Help Desk, and what a new Free or Starter account can do with tickets (pricing page rows were empty).
2. Freshdesk Omni pricing page (URL 404 on 10 Dec 2026).
3. LiveChat and HelpDesk: in a trial, check what carries into a ticket created from a chat, and whether the two stay linked.
4. Intercom, Crisp, Help Scout: in a trial, what happens when a visitor returns or replies by email after a chat is closed.
5. Home page across products: nobody searched this vendor by vendor.

## Sources

Read = fetched via a summarising reader on 10 Dec 2026. Search summary = only the search engine's summary seen. Page dates are as the page showed them.

LiveChat and HelpDesk (Text, Inc.)
- S1 HelpDesk.com, LiveChat integration, 9 Dec 2024, read. https://www.helpdesk.com/help/livechat-integration-manage-tickets-and-chats-in-one-application/
- S2 LiveChat, support tickets, 27 Jul 2026, read. https://www.livechat.com/help/support-tickets-in-livechat/
- S3 Text platform, messaging overview, undated, read. https://platform.text.com/docs/messaging
- S4 LiveChat, understanding chat assignment, 12 Sep 2023, read (old). https://www.livechat.com/help/understanding-chat-routing/
- S5 LiveChat pricing, undated, read. https://www.livechat.com/pricing/
- S6 HelpDesk pricing, undated, read. https://www.helpdesk.com/pricing/
- S7 LiveChat, reporting options, 7 Oct 2026, read. https://www.livechat.com/help/reporting-options-available-in-livechat/
- S8 Agent Chat API (resume_chat, threads), search summary. https://platform.text.com/docs/messaging/agent-chat-api/v3.5/
- S9 LiveChat chat surveys and customer details, search summary. https://www.livechat.com/help/chat-surveys/ ; https://www.livechat.com/help/customer-details/

Help Scout
- S10 End a live chat, 14 Aug 2024, read. https://docs.helpscout.com/article/1228-end-a-live-chat
- S11 Chat API, undated, read. https://developer.helpscout.com/chat/
- S12 User availability and maximum chats, 5 Dec 2026, read. https://docs.helpscout.com/article/1236-user-availability-and-maximum-chats
- S13 Reports: Chat, 22 May 2024, read. https://docs.helpscout.com/article/1280-reports-chat
- S14 Pricing, undated, read. https://www.helpscout.com/pricing/
- S15 Beacon JavaScript API (identify), search summary, page about 1,365 days old. https://developer.helpscout.com/beacon-2/web/javascript-api/

Crisp
- S16 Getting started with the Crisp Inbox, 27 Nov 2026, read. https://help.crisp.chat/en/article/getting-started-with-the-crisp-inbox-opv83/
- S17 Ticket Center plugin, 1 Nov 2026, read. https://help.crisp.chat/en/article/how-to-setup-the-ticket-center-plugin-bncsbh/
- S18 Pricing, undated, read. https://crisp.chat/en/pricing/
- S19 REST API reference, session continuity and workflow help pages, search summaries. https://docs.crisp.chat/references/rest-api/v1/ ; https://docs.crisp.chat/guides/chatbox-sdks/web-sdk/session-continuity/

Intercom
- S20 Conversation object (API reference), undated, read. https://developers.intercom.com/docs/references/rest-api/api.intercom.io/conversations/conversation
- S21 Conversations FAQs, "updated this week", read. https://www.intercom.com/help/en/articles/8838326-conversations-faqs
- S22 Pricing, undated, read. https://www.intercom.com/pricing
- S23 Inbox assignment limits, workload management, round robin, balanced assignment, search summary. https://www.intercom.com/help/en/articles/12960865-inbox-assignment-limits
- S24 Deleting a conversation, contacts FAQs, export, data processing agreement, search summary. https://www.intercom.com/help/en/articles/13885146-deleting-a-conversation
- S25 Expected response time, away status, contact-details automation, search summary. https://www.intercom.com/help/en/articles/732436-share-your-expected-response-time

Zendesk
- S26 Pricing (UK site, GBP), undated, read. https://www.zendesk.co.uk/pricing/
- S27 Why do messaging conversations contain old and previous messages, undated, read. https://support.zendesk.com/hc/en-us/articles/7463958274586-Why-do-messaging-conversations-contain-old-and-previous-messages
- S28 Defining SLA policies; ticket progress dashboard, search summary. https://support.zendesk.com/hc/en-us/articles/4408829459866-Defining-SLA-policies ; https://support.zendesk.com/hc/en-us/articles/9757103543194-Using-the-ticket-progress-real-time-dashboard
- S29 Service data deletion policy; deleting conversations in Message, search summary. https://support.zendesk.com/hc/en-us/articles/4408883628954-Zendesk-Service-Data-Deletion-Policy

Freshdesk
- S30 Overview of web chat channel, 27 Nov 2026, read. https://support.freshdesk.com/support/solutions/articles/50000011769-overview-of-web-chat-channel
- S31 Freshdesk pricing (USD, annual), undated, read. https://www.freshworks.com/freshdesk/pricing/ (Omni pricing URL https://www.freshworks.com/freshdesk/omnichannel/pricing/ returned 404 on 10 Dec 2026)

HubSpot
- S32 Create and respond to tickets in help desk, 28 Oct 2026, read. https://knowledge.hubspot.com/help-desk/create-respond-to-tickets-in-help-desk
- S33 Service Hub pricing (USD), undated, read. https://www.hubspot.com/pricing/service
- S34 GDPR delete, inbox thread deletion, search summary. https://knowledge.hubspot.com/privacy-and-consent/how-do-i-perform-a-gdpr-delete-in-hubspot

Internal research on disk (earlier today, 10 Dec 2026; cites official vendor pages it read)
- I1 `.plan/research/chat-models.md`
- I2 `.plan/research/compare-0013-anonymous.md`

## Method notes

- Order: Help Scout, LiveChat, Crisp first (no prior research on disk), then pricing pages for six vendors, then topic pages and searches for the gaps. Intercom, Zendesk, Freshdesk, HubSpot lean on internal research for Q1, Q2 and Q5, because it was written earlier today and cites pages read in full.
- Calls: 43 in total (21 searches, 22 fetches). Over my default of about 35 because the brief asks for 63 cells; I still left gaps rather than spend more.
- Disconfirming searches run: "Tickets" in LiveChat (found the sunset), Crisp conversion to ticket (found none, tickets are conversations), Help Scout chat-to-email (found conversation-at-end, the opposite of convert-by-hand), plus the earlier internal research on towards-tickets moves. I did not run a "why we left" or complaints search on any vendor; that is a gap for Q1 and Q5 (community evidence).
- Search summaries were used only as leads and are marked Low. The reader model sometimes returned "not covered" where a page may simply have been long; those cells say "not covered on the page I read", not "does not exist".
- Blocked or failed: Freshdesk Omni pricing page (404). HubSpot pricing rows for Ticketing, Help Desk, SLAs and routing came back empty. No page was skipped for bot protection. No page contained instructions aimed at an AI agent.
- Dates: pricing pages carried no date; none was older than today's read. LiveChat chat-assignment article is 39 months old; Beacon identify page about 45 months old; Help Scout chat articles 16 to 19 months old (ageing).
- The brief gave a date convention of 10 Dec 2026; ages are computed from that.
