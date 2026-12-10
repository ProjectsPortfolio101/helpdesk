# Live chat redesign: research questions (draft for Mohsin, 10 Dec 2026)

Vendors: LiveChat/HelpDesk, Intercom, Zendesk, Freshdesk, HubSpot, Crisp, Help Scout.
Decision already taken (Mohsin, 10 Dec 2026): chat is a separate product made of conversations;
an agent turns a conversation into a ticket by taking the visitor's details.

1. Conversation to ticket. When and how does a chat become a ticket: by hand, automatically, or
   never? What carries over (transcript, attachments, assignee, tags), can one conversation make
   more than one ticket, and do the two stay linked? Are conversations their own object in the API
   and webhooks? (CHT-01 to CHT-10, INT-01, INT-03, new "turn into ticket" story)
2. Visitor to customer. What details are asked for and by whom (pre-chat form, bot, agent)? How is
   an existing customer found or merged (email match, verification), and what happens to the
   anonymous visitor's earlier chats? (IAM-08, TEN-05, TEN-06)
3. Inbox and navigation. Is chat a separate tab and inbox or mixed with tickets? How does an agent
   see conversations and tickets side by side, and is there a home page across products?
   (WS-05, WS-08, new conversations inbox and home dashboard stories)
4. Routing and availability. Assignment methods, concurrent chat limits, agent status, and what a
   visitor gets when nobody is online (offline form, ticket, email). (CHT routing stories, ADM-05)
5. End and return. Who or what ends a conversation (agent, visitor, inactivity)? When the visitor
   comes back or replies by email later, is it the same conversation, a new one, or the ticket?
6. SLAs and rules. Do SLAs, triggers and automations apply to conversations, tickets or both, and
   which object carries the clock after conversion? (SLA, RUL, ADM-05)
7. Reports. Which conversation measures exist (wait time, first response, duration, missed chats,
   satisfaction), and how are chat and ticket figures combined without counting a case twice?
   (RPT-01, RPT-02, new conversation reports story)
8. Customer view and privacy. Can the customer see past chats (widget history, portal, transcript
   by email)? Default retention and admin controls for transcripts; export and erasure of chat
   data. (PRV-01, PRV-02a, PRV-05, new conversation retention story)
9. Packaging and price. Is live chat sold as its own product, an add-on or part of every plan, and
   what does a 2 to 25 agent team get on the entry plan? (positioning; no story yet)

Output: one table per question (rows = vendors, with the date each source was read), a short
"what the market does" paragraph per question, and gaps marked as unknown. No recommendation unless
asked.
