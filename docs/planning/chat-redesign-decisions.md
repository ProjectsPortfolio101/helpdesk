# Live chat redesign: decisions log

Mohsin's decisions on the nine research questions (`research/chat-redesign-questions.md`), taken one
at a time from the findings in `research/chat-redesign-vendors.md`. Each becomes a PRD change on a
`prd/<topic>` branch once the set is complete.

| # | Date | Question | Decision | Options not taken |
| --- | --- | --- | --- | --- |
| 1a | 10 Dec 2026 | How does a conversation become a ticket? | By hand only: the agent turns it into a ticket after taking the visitor's details. The ticket keeps a one-way link to the conversation (as Intercom); a ticket never turns back into a conversation. Automatic conversion by rule is a possible later story, behind the PRD cut order. | Rules that convert automatically; automatic at the end of every chat |
