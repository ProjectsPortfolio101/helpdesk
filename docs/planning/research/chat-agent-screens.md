# What an agent's live chat screen looks like in seven helpdesk and chat products (benchmark)
Brief: 10 Dec 2026 · All pages read 10 Dec 2026 · Page dates Nov 2022 to Dec 2026 (each cited) · Vendors: Zendesk, Intercom, Freshdesk Omni / Freshchat, HubSpot, LiveChat, Crisp, Help Scout (all docs-read; none hands-on) · Web calls: 48 of about 50
Key: [vendor doc] a help article from the vendor. [practitioner] a community thread, blog or review text. [F] stated in a page I read; [S] only in a search summary (a lead, rated Low); [I] my inference; [?] not found. Confidence: High, Medium, Low.
Earlier work (cited, not repeated): `chat-redesign-vendors.md` and `chat-statuses-idle-csat.md` (both 10 Dec 2026, internal research). They cover routing, ending, statuses, inactivity timers and CSAT; this file covers what the agent sees.

How to read this. Every page was read through a small summarising reader, not a browser. I saw no screenshots. "Not found" means not found in the pages I read, not that it does not exist.

## Question card
Decision: what functionality and usability bar the agent chat screen must meet, in the shared inbox of the MVP. Question: for each of 7 products, what do the vendor's agent-screen help pages say, and what do hands-on users say about the screen? Hypotheses (neutral): H1 the 7 products converge on one layout (list, conversation, side panel); H2 they split into at least two distinct designs; H3 (rival) layout is similar but the differences that practitioners care about are alerts and speed, not layout. What would change the picture: a vendor whose chat screen has no list or no side panel; practitioners praising a feature that few vendors have. Out of scope: designs, recommendations, pricing beyond plan gates.

## Bottom line
Overall confidence: Medium on what the vendor docs describe; Low on what practitioners experience. G2, Capterra, TrustRadius and Software Advice all returned HTTP 403 to me, and I did not try to get round that, so every review count below comes from search summaries, not read pages. Reddit could not be searched with my tools.

- Layout is largely shared. 6 of 7 show a conversation list beside the open conversation and a customer side panel (Zendesk uses ticket tabs at the top instead of a list). [F] for Intercom, Crisp, HubSpot; Freshchat [F, 2022 doc]; LiveChat and Help Scout name the list but not the panel order. Verdict on H1: Mostly supported (6 of 7). Medium.
- Composer basics are universal in the docs: internal note and saved replies in 7 of 7; AI help in 6 of 7 (LiveChat's article describes none). Medium.
- The things only one or two vendors document are the "live" features: a preview of the visitor's unsent text (LiveChat only), read receipts (Zendesk, Intercom), teammate presence (Intercom), covert supervision and take-over (LiveChat, Zendesk). Medium.
- The practitioner complaint I saw most often is missed or weak new-chat alerts: 5 of 7 vendors, 12 items, only 1 read in full. Low-Medium.
- H3 gets some support: practitioners rarely complain about the layout and often complain about alerts, speed and density. Low.

## What I could not establish
- First-hand reviews with dates, role and company size: all review sites blocked (403) on 10 Dec 2026, tried G2, Capterra, TrustRadius, Software Advice. A human could open G2 and Capterra, filter to 2025-2026 and "customer support" roles, and count mentions per theme.
- Reddit and Hacker News: searchable only through general queries, which returned vendor and affiliate pages; no thread found.
- Freshdesk Omni's own chat screen: no page found. Only older Freshchat pages (2022, 2023) and snippets. A trial look is the only way to settle it.
- Intercom's list indicators (unread, waiting, SLA), HubSpot's waiting and unread indicators, and visitor page history in Intercom and Zendesk: not found in pages read.
- Typing indicator in Zendesk: one search summary says ticket tabs show it; the page I read says nothing. Treat as unproven.
- Emoji, read receipts and typing for most vendors: the pages are silent, which I record as "unknown", not "no".

## Vendor walk-throughs
Each block follows the brief's seven points. "Plan" notes give the plan a feature needs where the page says.

### Intercom (Inbox) · confidence Medium
1. Layout [vendor doc, "updated today", read 10 Dec 2026]: three collapsible panels: navigation menu on the far left, conversation list in the middle, conversation details on the right. Keys `[` and `]` collapse them. The left Inbox sidebar holds pinned inboxes, folders and views. Two list layouts: Chat and Table (toggle `L`).
2. List: custom views are shared workspace-wide, folders are personal; table columns can be saved per view per teammate. In Table view, avatars of teammates appear on rows so you can see who is on a conversation [S]. Unread, waiting and SLA indicators: [?]. Concurrent-chat limit: assignment limits exist (prior research).
3. Conversation: customer typing is visible in the team inbox; a customer's first message shows "Not yet seen" until a teammate starts replying, then "Seen" [vendor doc, 25 Aug 2026]. Customers see a teammate typing only after a first reply. Macros (formerly saved replies) open by icon, `\` or `#`; also work in notes [S]. Copilot answers can be added to the composer; "Smart Reply" greyed text is AI-suggested [S]. Notes: yes [S]. Sneak peek of unsent text: [?].
4. Side panel: assignee, team and linked tickets (fixed); user data; apps pinned and reordered by drag; admins can set sections per role. Pinned attributes cannot be reordered [S]. Page history, location, device: [?].
5. Supervision: only presence: "teammate presence" shows who else is viewing a conversation; an admin setting can turn it off (Settings, Inbox) [practitioner, community thread, staff answer 21 Apr 2023]. Watch, whisper, take-over as named features: [?].
6. Notifications: [?] not in pages read.
7. Practitioners [S]: praise unified inbox and clean interface; complain about price, routing, and the inbox sometimes loading conversations slowly. 1 Capterra snippet each; individual review dates not seen. Low.

### Zendesk (Agent Workspace, messaging) · confidence Medium
1. Layout [vendor doc, undated]: a main conversation area plus a context panel on the right; accepted conversations open as ticket tabs along the top; messages on tickets you do not have open land in a notifications list; personal Views list all your messaging tickets. No separate chat list pane. Tabs show requester name, last message and a typing indicator [S].
2. List: a New ticket waits for acceptance; an active "Accept" button appears at the top. "New message" indicator in the conversation. Ticket statuses apply (prior research). Other agents' chats: a manager builds a View; the live dashboard in Explore is slated for removal on 25 Jan 2027 [S]. Concurrency: capacity-based routing (prior research).
3. Conversation: the composer switches between public reply and internal note; macros and shortcuts; attachments and emoji for social messaging, emoji for email and notes via Apps; formatting for email and notes. Delivery status in the composer: Sent, Read, not delivered [F]. AI help in the composer: not described on that page; a practitioner says Copilot suggests replies [practitioner, Sep 2026, claim of 6 weeks with 22 agents, unverifiable]. Transfer: change the assignee or group. End: set status to Solved.
4. Side panel: User tab with essentials card (contact details, time zone, language); Interactions list of recent conversations and tickets; Apps; Knowledge [S]. Page history, device: [?].
5. Supervision [S]: a supervisor opens the ticket to watch a chat but cannot take it over, end it or reassign it; only the assignee can message the customer; others "join" through an internal note, or click "Take it" in the Assignee field; an admin setting lets non-assignees send public replies via @mention.
6. Notifications [vendor doc]: sounds on by default, configurable; sound stops when an agent reaches the chat limit; a "Test Notification" button exists. Zendesk staff said in a 2023 thread that sound covers updates and assignee chats only, and suggested a third-party notifier app [practitioner, Feb to Oct 2023].
7. Practitioners: alerts (1 thread read: intermittent sound, none with "Assigned" routing; plus 3 thread summaries); density (3 items: "work console", information-dense, steep learning curve for 1-3 person teams); unified inbox praised (2). One second-hand quote from a Mar 2024 r/Zendesk user: no way for the agent to end a chat; the page says it has since shipped. Low-Medium.

### Freshdesk Omni / Freshchat · confidence Low
1. Layout: Freshchat inbox is conversation list (left), conversation (middle), apps and details pane (right) [vendor doc, 16 Nov 2022 and 26 Jun 2023, old]; the left pane collapses or opens on hover. Omni: the ticket details page is the workspace for chat, email and social (conversation, properties and extra-info panes) [S].
2. List: default views New, Assigned to Me, All Assigned, Resolved, Bot Conversations; custom views by topic, status, team member [F, 2022]. Filters by channel (topic) and status; optional grouping by customer; rename a conversation card [F, 2023]. Unread and waiting indicators: [?].
3. Conversation: canned responses, FAQs, images and files; private notes show as yellow bubbles [F, 2022]. Website chats stay active 24 hours. Typing, read receipts, emoji, AI: [?]. Copilot is a paid per-agent add-on [practitioner listicle, S].
4. Side panel: conversation properties, device (browser, OS), contact (IP, last seen, sessions); Shopify orders if connected [F, 2022]. Past conversations load in batches of 5 [S]. A Freshdesk app in the right pane shows related tickets; an agent can resolve a chat and convert it to a ticket [S].
5. Supervision: [?]. 6. Notifications: [?].
7. Practitioners [S]: single inbox and ease of use praised; push-notification failures and slowdown at peak volume reported (listicle sites). Low.

### HubSpot (Conversations inbox / Help Desk) · confidence Medium on layout, Low on chat detail
1. Layout [vendor doc, 23 Sep 2026]: left panel with search, filters (status, channel, contact, assignee, date), views (Unassigned, Assigned to me, All open, Chat, Bots, Email), sortable list and an availability dropdown; centre thread with an Owner dropdown; right sidebar.
2. List: sort oldest to newest. Everyone sees "All open". Unread and waiting indicators: [?].
3. Conversation: Reply and Comment tabs; comments are internal and allow @mentions; Insert menu (knowledge articles, snippets, templates); an AI "Write for me" button; a channel dropdown can switch a chat to email; close, transfer by Owner dropdown; email transcript. Typing, read receipts, emoji: [?].
4. Side panel: contact details with link to the record, associated ticket, other tickets and conversations, feedback, deals, company; custom objects Enterprise only [F]. Page views and location are not in the inbox sidebar [S]; a feature request asks for them. Sections cannot be hidden or reordered [S, community idea].
5. Supervision: [?].
6. Notifications [practitioner, community threads, dates unseen]: a single short sound, none when the tab is in the background, only for assigned chats; a beta lets users pick sounds; users ask for a ringing sound that repeats until accepted.
7. Practitioners [S]: CRM integration praised (2 items); no notification if a chatflow routes to no user or team; inbox less featured than Zendesk or Intercom (1 item each). Low.

### LiveChat (with HelpDesk) · confidence Medium
1. Layout [vendor doc, 27 Jul 2026]: Chats section with a list in three parts: my chats, queued chats, supervised chats; unassigned chats in a separate list. Panel order not stated; sidebar tab "Customer details" holds visitor data.
2. List: active chats at the top, inactive greyed at the bottom and not counted toward the chat limit; sort newest or oldest; hover and click x to close. A queued chat can be opened and watched but not answered until assigned (prior research).
3. Conversation: Enter sends; `#` canned responses; autocomplete on Team and above (English, not mobile); emoji picker and reactions; files by clip, drag or paste; private messages agents only. Sneak peek shows what the visitor types before sending. Menu "...": transfer (private note on Business and Enterprise), create ticket, ban, stop chat. Read receipts and AI: not described.
4. Side panel: name, email, time zone, location, pre-chat survey answers, visited pages count and time, previous visits and chats, device [F]. In Traffic [Mar 2025]: last page, country-state-city, device type, OS, browser, previous chat count, visit count.
5. Supervision [vendor docs, Feb and Mar 2025, ageing]: Engage, Traffic, "Supervise chat"; the Traffic page says neither agent nor visitor sees you join; whispers appear in a bubble only agents see; the supervised agent can reply privately and a lead can take over on Business and Enterprise only. The supervision page does not say whether the agent is told, so the two pages differ slightly.
6. Notifications: in-browser notifications for new messages [F]; custom sounds and a "visitors in the queue" push [S, prior research].
7. Practitioners [S]: sneak peek called a time-saver (1 blog); mobile app lag and slow loading under high traffic (G2 summary, 1 item); one hands-on test found mobile performance strong. Low.

### Crisp (Inbox) · confidence Medium on layout, Low on practitioners
1. Layout [vendor doc, 27 Nov 2026]: conversation list left, conversation middle, customer sidebar right. Navigation: All conversations, a specific inbox, Assigned to me.
2. List: filters Unread, Pending (needs a first human reply), Unresolved (all open); custom filters; groups by status then recency, orderings include Longest Waiting and Most Recent [S]. Other agents' conversations: governed by sub-inbox access settings.
3. Conversation: Reply, `!` message shortcuts (Mini and above), `?` knowledge articles, attachments, Note (private, with mentions), scheduled replies, AI Tools (Rephrase, Fix grammar), Copilot summary, LiveTranslate. Typing, sneak peek, read receipts, emoji: [?]. Resolve from the header.
4. Side panel: who you speak with, assignee, previous conversations, segments, custom data, connected apps; "Edit widgets" shows, hides or reorders, for your own view only. A widget for last browsed pages and one for visitor device exist [S]; the main doc does not list them.
5. Supervision: [?]. 6. Notifications: account settings control online state and alerts; push troubleshooting article exists; details [?].
7. Practitioners [S]: notification failures and missed requests (2 items, one 2018); no "mark as unread" (1 listicle); mobile lacks some desktop features (1); 2022 review calls notifications good. Low.

### Help Scout (Beacon chat) · confidence Medium on doc, Low on practitioners
1. Layout [vendor doc, 4 Dec 2026]: a "Chats" folder at the top of the folder list in any Inbox with a chat-enabled Beacon, opening the chat interface with available teammates and chat sessions; customer sidebar by a button at the top of the chat. Panel order: [?].
2. List: new requests in the left sidebar marked "Waiting"; each teammate's number of queued chats is set per user. Other agents see assigned chats and may add private notes in real time but cannot reply.
3. Conversation: accept by opening it or typing and pressing Enter; AI Assist on Plus and Pro (sparkle icon on selected text); saved replies for chat via related articles; tags. Emoji, attachments, typing, read receipts: [?]. Assignee icon to reassign (to Available or Assign Only users).
4. Side panel: the visitor's Beacon activity history; anonymous visitors show as "Unidentified Visitor"; link a chat to a customer by entering an email. Location, device, earlier conversations: [?].
5. Supervision: viewing and private notes only; no whisper-to-agent, take-over or covert mode found.
6. Notifications: in-app sound and yellow pop-up on a new chat, assignment or message; in-app alerts cannot be switched off and the sound cannot be changed (prior research).
7. Practitioners [S]: alerts too tied to the operating system, easy to miss (1 G2 item); no native mobile app for live chat (1 AWS Marketplace item); Slack chat integration hides agent replies (1). Low.

## Benchmark table
y = documented in a page I read or a search summary; n = a source says it is absent; ? = not found (counted as not-yes, so counts are a floor). Class: Common 5+ of 7, Frequent 3-4, Differentiator 1-2. Order: Zendesk, Intercom, Freshchat/Omni, HubSpot, LiveChat, Crisp, Help Scout.

| Behaviour | Zen | Int | Fre | Hub | Liv | Cri | HSc | Yes | Class |
|---|---|---|---|---|---|---|---|---|---|
| Conversation list pane beside the open chat | n (tabs) | y | y | y | y | y | y | 6 | Common |
| Customer side panel | y | y | y | y | y | y | y | 7 | Common |
| Internal note in the composer | y | y | y | y | y | y | y | 7 | Common |
| Saved or canned replies | y | y | y | y | y | y | y | 7 | Common |
| Agent can open a colleague's chat, view only | y | y (I) | y (S) | y | y | y (access settings) | y | 7 | Common (weak: 4 of 7 are [F]) |
| Link to the customer record | y | y | y | y | ? | y | y | 6 | Common |
| Reassign or transfer from the conversation | y | y | ? | y | y | y | y | 6 | Common |
| AI help in the composer | y | y | y | y | n | y | y | 6 | Common |
| File attachments in the composer | y | ? | y | y | y | y | ? | 5 | Common |
| Previous conversations in side panel | y | ? | y | y | y | y | ? | 5 | Common |
| Concurrent-chat limit per agent | y | y | ? | ? | y | ? | y | 4 | Frequent |
| Close or resolve control on the chat | y | ? | ? | y | y | y | ? | 4 | Frequent |
| New or waiting chat flagged in list or top bar | y | ? | ? | ? | y | y | y | 4 | Frequent |
| Custom fields or custom data in side panel | ? | y | y | y | ? | y | ? | 4 | Frequent |
| Sound alert on a new chat | y | ? | ? | y | y | ? | y | 4 | Frequent |
| Visitor typing visible to agent | y (S) | y | ? | ? | y | ? | ? | 3 | Frequent |
| Desktop or browser pop-up | y | ? | ? | ? | y | ? | y | 3 | Frequent |
| Lead can watch an agent's live chat | y | ? | ? | ? | y | ? | y | 3 | Frequent |
| Private note inside another agent's chat | y | ? | ? | ? | y | ? | y | 3 | Frequent |
| Device or browser shown | ? | ? | y | ? | y | y (S) | ? | 3 | Frequent |
| Emoji picker | y | ? | ? | ? | y | ? | ? | 2 | Differentiator |
| Read receipts visible to agent | y | y | ? | ? | ? | ? | ? | 2 | Differentiator |
| Agent can reorder or hide side-panel sections | ? | y | ? | n | ? | y | ? | 2 | Differentiator |
| Pages visited shown in side panel | ? | ? | n | n | y (count, last page) | y (S) | y (Beacon activity) | 3 | Frequent (weak) |
| Take over another agent's chat | y | ? | ? | ? | y (Business+) | ? | n | 2 | Differentiator |
| Agent turns a chat into a ticket by hand | n/a | ? | y | ? | y | ? | n/a | 2 | Differentiator |
| Sneak peek of unsent visitor text | ? | ? | ? | ? | y | ? | ? | 1 | Differentiator |
| Covert supervision (agent not told) | ? | ? | ? | ? | y | ? | ? | 1 | Differentiator |
| Teammate presence on the same chat | ? | y | ? | ? | ? | ? | ? | 1 | Differentiator |
| Sound can be changed by the agent | y | ? | ? | y (beta) | ? | ? | n | 2 | Differentiator |

Notes on the table. Zendesk and Help Scout create the record differently (a chat is a ticket in Zendesk; Help Scout makes an email conversation when the chat ends), so "by hand" is not applicable there. "Pages visited" is weak: LiveChat gives a count and total time, not a list. Plan gates read: LiveChat take-over and private reply Business and Enterprise; LiveChat autocomplete Team and above; Crisp shortcuts Mini and above; Help Scout AI Assist Plus and Pro; HubSpot custom objects Enterprise; Zendesk Explore live dashboard Enterprise (prior research). Most other rows: plan not stated.

## Top 10 things practitioners say make a chat screen good or bad
Counts are items seen (thread, review summary or blog), with vendors in brackets. Only 4 items in the whole list were read in full (P1, P3, P4, P6); the rest come from search summaries, so treat every count as a floor and Low confidence.
1. Bad: new-chat alerts that are missed (single chime, silent in a background tab, only for assigned chats, push failures, no repeat until accepted). 12 items, 5 of 7 vendors (Zendesk 4, HubSpot 4, Crisp 2, Help Scout 1, Freshchat 1).
2. Bad: alerts or chats going to the wrong people (offline agents assigned, unscheduled agents popped, no notice if routing is empty). 3 items, 2 vendors (Zendesk 2, HubSpot 1).
3. Bad: slow loading or lag, mostly under volume. 5 items, 4 vendors (Zendesk 1, Intercom 1, LiveChat 2, Freshchat 1).
4. Good: one inbox for chat and email with the customer's history beside it. 5 items, 4 vendors (Intercom, Zendesk 2, HubSpot, Freshchat).
5. Bad: a dense, admin-heavy screen that new agents learn slowly. 4 items, 2 vendors (Zendesk 3, HubSpot 1; Intercom is described as more chat-oriented in 1).
6. Good or missing: seeing who else is in the same chat (avoids double replies). 3 items, 1 vendor (Intercom community threads, one where the setting had been switched off).
7. Good: customer context from the CRM beside the chat. 3 items, 2 vendors (HubSpot 2, Zendesk 1).
8. Good: seeing the visitor type before they send (sneak peek). 1 item, 1 vendor (LiveChat).
9. Bad: gaps in the chat life cycle: no way to end a chat (since fixed, per one source), a chat that ends when no one replies, no "mark as unread". 3 items, 3 vendors (Zendesk, HubSpot, Crisp).
10. Bad: weaker mobile apps than desktop. 4 items, 3 vendors (LiveChat 2, Crisp 1, Help Scout 1); 1 contrary item (LiveChat mobile performance found strong).

## Movement over time
Not enough for a trend. Dated events I saw: Zendesk's Explore live dashboards slated for removal 25 Jan 2027 [S, 1 vendor]; Intercom saved replies renamed macros [S, undated]; Freshdesk's new CSAT module for accounts after Dec 2025 (prior research). Under 3 independent events pointing one way, so I make no claim.

## Evidence against the working hypotheses
H1 (shared layout): contradicted by Zendesk (no list pane, tabs) and unproven for Help Scout and LiveChat (panel order not stated). H2 (two or more designs): partly true, Zendesk differs; Intercom offers two list layouts itself. I looked for a vendor with no side panel and found none. Not run: a mirror search for "chat screen without a list".

## Questions this does not answer
What any screen looks like (no screenshots seen); response speed in practice; how many agents on a plan can use each feature; Freshdesk Omni's own chat view; whether Crisp and Help Scout show visitor typing.

## Evidence log (read 10 Dec 2026; "full" = fetched through the reader; "snippet" = search summary only)
| # | Vendor · URL | Type · tier | Page date | Age | Read | Used for |
|---|---|---|---|---|---|---|
| V1 | Zendesk · support.zendesk.com/hc/en-us/articles/4408843683226 | vendor doc | undated | undated | full | composer, tabs, Accept, status |
| V2 | Zendesk · articles 4408844108826, 4408829170458 | vendor doc | undated | undated | snippet | tab typing indicator, Interactions |
| V3 | Zendesk · articles 4870021625498, 6461188429210, 5177892184858 | vendor doc | undated | undated | snippet | view only, Take it, @mention |
| V4 | Intercom · intercom.com/help/en/articles/7911926 | vendor doc | "updated today" | current | full | layout |
| V5 | Intercom · articles/258 | vendor doc | 25 Aug 2026 | current | full | typing, Seen |
| V6 | Intercom · articles 6584504, 8587194, 8838326; changes/157475 | vendor doc | undated | undated | snippet | macros, Copilot, presence |
| V7 | LiveChat · livechat.com/help/how-to-chat-section/ | vendor doc | 27 Jul 2026 | current | full | list, composer, details |
| V8 | LiveChat · /help/traffic/ | vendor doc | 3 Mar 2025 | ageing | full | visitor data, supervise |
| V9 | LiveChat · /help/in-chat-cooperation-transfers-and-supervision/ | vendor doc | 11 Feb 2025 | ageing | full | whisper, take-over, plans |
| V10 | HubSpot · knowledge.hubspot.com/articles/kcs_article/conversations/use-the-conversations-inbox | vendor doc | 23 Sep 2026 | current | full | layout, composer, sidebar |
| V11 | HubSpot · chatflows/chat-with-logged-in-visitors and others | vendor doc | undated | undated | snippet | sidebar |
| V12 | Crisp · help.crisp.chat/en/article/getting-started-with-the-crisp-inbox-opv83/ | vendor doc | 27 Nov 2026 | current | full | layout, composer, sidebar |
| V13 | Crisp · help articles on sidebar widgets and ordering | vendor doc | undated | undated | snippet | page history, order |
| V14 | Help Scout · docs.helpscout.com/article/1238 | vendor doc | 4 Dec 2026 | current | full | chat folder, Waiting |
| V15 | Freshchat · crmsupport.freshworks.com 50000004836 | vendor doc | 16 Nov 2022 | old | full | inbox, views |
| V16 | Freshchat · 50000006168 | vendor doc | 26 Jun 2023 | old | full | list filters |
| V17 | Freshchat/Freshdesk · views, ticket details, chat-to-ticket articles | vendor doc | 2022-2024 | old | snippet | views, ticket conversion |
| P1 | Zendesk community thread "Chat sounds" (community.zendesk.com/fid-13/tid-13176) | practitioner (users and staff) | 10 Feb to 16 Oct 2023 | old | full | alerts |
| P2 | Zendesk community threads (Agent Workspace issues, transfer sound, social-messaging sound request) | practitioner | undated | undated | snippet | speed, alerts |
| P3 | eesel · eesel.ai/blog/zendesk-messaging-app (competitor-written; quotes a Mar 2024 r/Zendesk user) | practitioner (second-hand) | 14 Jun 2026, updated 14 Oct 2026 | current | full | end-chat gap |
| P4 | getomnichannel · /live-chat-software/zendesk-chat-review/ (claims a 6-week test) | practitioner | 11 Sep 2026 | current | full | complexity |
| P5 | Hiver, workflowautomation, Macha, chatim (Zendesk reviews) | practitioner (affiliate or competitor) | 2025-2026 | mixed | snippet | density |
| P6 | Intercom community, 17 Apr 2023 thread (+ 2 others) | practitioner (user and staff) | Apr 2023 | old | full (1) / snippet (2) | presence |
| P7 | Capterra Intercom reviews pages | practitioner | pages labelled 2026; review dates unseen | ageing | snippet | inbox praise, loading |
| P8 | G2 and Capterra Crisp; listicles (trtc, chatimize, others) | practitioner | 2018 to 2026 | mixed | snippet | notifications, unread |
| P9 | G2, Capterra LiveChat; quickconnect, proxvela, getomnichannel, agentwhispers | practitioner | 2026 | current | snippet | sneak peek, mobile |
| P10 | G2 and AWS Marketplace Help Scout reviews | practitioner | undated | undated | snippet | alerts, mobile |
| P11 | HubSpot community Ideas threads (4); chatsy and other HubSpot reviews | practitioner | undated | undated | snippet (fetch 403) | alerts, sidebar |
| P12 | Freshchat and Omni listicles (northstark, tidio, peerspot, others) | practitioner | 2026 | current | snippet | notifications |

## Method notes
Queries: one concept per query, vendor docs hosts first, then open for complaints and community. Disconfirming searches: "complain slow clunky", "downsides limitations", "notification missed chats", "cons cluttered". I did not run mirror queries such as "chat screen without a list". Blocked (HTTP 403, not worked round): G2, Capterra, TrustRadius, Software Advice, HubSpot community thread 207870 and 331266. Not found (404): one Zendesk Korean-language community URL. Two searches failed on domain-filter errors (reddit.com and pcmag.com not accessible to the search tool). One redirect was followed once (Zendesk community). Search summaries and the page reader can omit or misstate; every [S] item is a lead. Several review blogs claim hands-on tests I cannot verify; I used them as practitioner voice with that caveat. A Tidio-hosted claim of a Salesforce purchase of Intercom was single-source and off-topic; I ignored it. No page held instructions addressed to an AI. No reviewer names recorded; no project data used in queries.
