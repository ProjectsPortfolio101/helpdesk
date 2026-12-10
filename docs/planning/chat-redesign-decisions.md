# Live chat redesign: decisions log

Mohsin's decisions on the nine research questions (`research/chat-redesign-questions.md`), taken one
at a time from the findings in `research/chat-redesign-vendors.md`. Each becomes a PRD change on a
`prd/<topic>` branch once the set is complete.

| # | Date | Question | Decision | Options not taken |
| --- | --- | --- | --- | --- |
| 1a | 10 Dec 2026 | How does a conversation become a ticket? | By hand only: the agent turns it into a ticket after taking the visitor's details. The ticket keeps a one-way link to the conversation (as Intercom); a ticket never turns back into a conversation. Automatic conversion by rule is a possible later story, behind the PRD cut order. | Rules that convert automatically; automatic at the end of every chat |
| 1b | 10 Dec 2026 | What goes into the ticket? | The transcript is copied as one read-only internal note (customers never see it); attachments are shared, not copied, and a file is kept while either the conversation or the ticket needs it; tags and the converting agent as assignee carry over; the link back is kept. Carried to question 8: erasure, export and retention must cover both the conversation and the copied note. | Copy everything as messages; link and summary only |
| 1c | 10 Dec 2026 | Can one conversation make more than one ticket? | Yes: several tickets per conversation, each linked to it. Follow-ons: each ticket gets the transcript note under 1b (more copies for erasure and export to cover, question 8); reports must count a conversation once however many tickets it made (question 7). Open detail for the PRD review: whether each ticket copies the whole transcript or only the part the agent selects. | One ticket per conversation; one ticket per conversation plus adding later chats to an open ticket |
| 1d | 10 Dec 2026 | Are conversations their own object in the API and webhooks? | Yes, read-only in the MVP: conversations can be listed and read (with transcript) through the API, and three webhook events are sent: conversation started, conversation ended, conversation turned into a ticket. A ticket shows which conversation it came from. Writing to conversations from outside (sending messages, closing, converting) is a possible later story. Needs security review (personal data leaves the helpdesk through webhooks). | Full read and write API; none in the MVP |
