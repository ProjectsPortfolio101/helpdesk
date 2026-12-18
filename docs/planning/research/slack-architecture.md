# How Slack does real-time messaging, and how our design compares

Research date: 10 Dec 2026. Read-only; nothing in the repo was changed.
Every Slack fact below is dated. Most of Slack's public engineering writing is from 2017 to 2023,
so treat it as "how they did it then", not "how they do it today". Where Slack has not published
something, this document says so rather than guessing.

## 1. How Slack works

**Purpose difference first.** Slack is team chat between colleagues, at enormous scale (millions of
people online at once). We build customer-support live chat for small teams (2 to 25 agents), where
every chat is also a support ticket. Most of Slack's hard problems (millions of channels, one
company with 200,000 users) do not exist for us. Some of ours (a chat is a legal-ish record, a
ticket, tenant-isolated) are not Slack's priority.

**The live connection (WebSockets: yes).**
- **WebSocket**: a long-lived two-way connection between browser and server, so the server can push
  messages without the browser asking. Every Slack client keeps one. (Slack blog, Apr 2023.)
- **Gateway Server (GS)**: a Java server that holds those WebSocket connections and forwards events
  to the connected clients. Stateful, kept in memory, deployed in several regions. (Apr 2023.)
- **Channel Server (CS)**: a Java in-memory server that "owns" a set of channels and their recent
  history. When a message arrives, the CS for that channel sends it to every Gateway Server that has
  someone subscribed to that channel; each GS passes it on to its connected clients. This pushing out to
  many recipients is called **fan-out**. (Apr 2023.)
- **Consistent hashing**: a way to decide which server owns which channel (hash the channel ID onto
  a ring of servers) so that adding or replacing a server moves only a small share of channels.
  Slack's "CHARM" managers look after the ring and replace an unhealthy Channel Server, which Slack
  says takes under 20 seconds. Consul is used for service discovery. (Apr 2023.)
- **Admin Server (AS)**: a stateless router between Slack's web back end and the Channel Servers.
  (Apr 2023.)
- **Flannel**: Slack's in-house "edge cache", a service near users that holds a copy of user,
  channel and bot data. A client connects to Flannel, gets a much smaller start-up payload (7x smaller
  on a 1,500-user team, 44x on a 32,000-user team), and Flannel serves reconnecting users from its
  cache so a mass reconnect does not hammer the database. (Slack blog, May 2017, updated Jun 2020.)
- **Envoy**: a proxy that forwards each client's connection to a Gateway Server. (Apr 2023.)

**Data storage (SQL: yes, MySQL).**
- **MySQL**: a traditional relational (SQL) database. Slack started as a PHP and MySQL application
  and stored everything in MySQL, split into **shards** (separate database servers, each holding
  some customers). The shard key was the **workspace** (customer company); a lookup table mapped each
  workspace to its shard. Each shard had two MySQL servers in different data centres, both able to
  take writes ("active-active"). (Slack blog, 1 Dec 2020, describing the early design.)
- **Why they outgrew it**: the biggest customers outgrew the biggest shard machine, hot spots were
  hard to spread, one shard failure took down every workspace on it, and the home-made routing was
  hard to operate. (Dec 2020.)
- **Vitess**: an open-source layer (born at YouTube) that sits in front of many MySQL servers and
  handles sharding, routing, failover and backups. Slack began evaluating it in fall 2016, started
  migrating in 2017, and by late 2020 ran about 99% of query load on it. Peak at the time: 2.3 million
  queries per second (about 2M reads, 300K writes); median latency 2 ms, 99th percentile 11 ms.
  (Dec 2020.) It lets Slack shard some data by channel instead of workspace.
- **Why not NoSQL**: Slack states it considered and ruled out DynamoDB, Cassandra, Spanner and
  CockroachDB because thousands of queries used MySQL-specific features and moving off the relational
  model would be too disruptive. So Slack's answer to "SQL or NoSQL?" is SQL, scaled by sharding. (Dec 2020.)
- **Job queue**: background work (sending notifications, link unfurling and so on) goes through a
  queue. It was Redis alone; after Redis ran out of memory and stopped accepting jobs, Slack put
  **Kafka** (a durable log) in front of Redis as a buffer, with two small Go services moving jobs in
  and out. Busiest days: over 1.4 billion jobs, peak 33,000 per second. (Slack blog, Dec 2017,
  updated Jun 2020; no exact date for the figures.)
- **Search**: Slack's own "Search at Slack" post says **Solr** (a Lucene-based search engine) powers
  search, with a two-stage ranking (cheap scoring in Solr, then re-ranking in the application).
  I read this only through a search summary, not the full post (date not confirmed).
  Several general blogs say Elasticsearch; they do not cite Slack, so ignore them.
- **Memcached / mcrouter (cache layer)**: I could not confirm this from a Slack source in this
  research. Not verified, so I make no claim.

**Languages.** The web application back end began as PHP 5 (2014), moved to **HHVM** (a faster PHP
engine) in 2016, and then to **Hack** (a typed PHP dialect), converted gradually (Slack blog and a
2019 talk by Scott Sandler). The real-time servers (Channel, Gateway, Admin, Presence) are Java;
the job-queue relay services are Go (Apr 2023; Dec 2017). Our Node.js and TypeScript choice is a
different language but does the same job as their web tier.

**Ordering, delivery, catch-up after a reconnect.** Slack's April 2023 real-time article does not
cover ordering or reconnect, and I found no Slack source that does. So: **not published** (in what I
could find). What is known: the Flannel post says reconnecting clients are served from cache to
absorb reconnect storms (2017). For third-party developers, Slack's legacy real-time API gives no
documented replay of events missed while disconnected; developer reports say missed events are
lost, and Slack's Events API docs suggest using it alongside WebSockets (read through search
summaries only). That is about the developer API, not Slack's own apps.

**Presence (online/away).** Presence Servers, in memory, track who is online, with users hashed to
servers. Clients ask through their Gateway Server and are notified only about users visible on screen
(Apr 2023). Presence was once 60% of all events by volume; subscribing only to users in view cut
presence events by 5x (QCon SF 2017 talk by Bing Wei; Flannel post, 2017).

**Scale figures (all dated).**
- Jan 2017 onward, Flannel at the edge; at peak about 4 million simultaneous connections and 600K
  client queries per second (Flannel post, May 2017). QCon talk (Nov 2017, posted Jan 2018): over 5
  million simultaneous connections and over 1 million queries per second; over 6 million daily active
  users. This is old: Slack has not, in what I found, published newer connection counts.
- Dec 2020: 2.3 million database queries per second at peak.
- Apr 2023: "millions of messages per day across millions of channels", messages delivered worldwide
  in about 500 ms, up to about 16 million channels per Channel Server host. The same article also says
  "tens of millions of channels per host" in its outlook section without explaining the gap.

## 2. Comparison with our design

Our design is taken from ADR 0001 (stack), ADR 0009 (rooms and authorisation), ADR 0010 (message
sequencing and outbox split) and ADR 0011 (presence), plus the brief you gave me. I read the
"Decision" sections of 0009 to 0011 only in part (first screenful), so details beyond that
are not checked.

| Concern | Slack | Ours | Same or different | Does it matter for us |
| --- | --- | --- | --- | --- |
| Live connection | WebSocket to Gateway Servers (Java), via Envoy proxy (2023) | Socket.IO over WebSocket only, inside the Fastify API (ADR 0009: no long-polling) | Same idea (WebSocket) | No. Socket.IO is a library on top of WebSocket; at our size one process can hold thousands of connections. Fallback is REST polling every 5 s, not long-polling. |
| Which server holds the connection | Dedicated Gateway tier, separate from the web tier | Same Node API process | Different | Reasonable. A separate tier pays off at millions of connections. At 25 agents plus their visitors, splitting would be extra work for no gain. |
| Getting a message to everyone in a channel | Channel Server per channel (consistent hashing), pushes to every Gateway Server, which pushes to clients | Rooms in Socket.IO; Valkey streams carry events between API servers | Same goal, different machinery | Fine. We do not need to place channels on servers; a shared bus and rooms is the standard small-scale answer. Revisit only if we run many API instances. |
| Edge cache and start-up payload (Flannel) | Needed because teams have up to 200,000 users | None; a chat has two or three parties | Different | No. We do not have the "load the whole company directory" problem. |
| Source of truth for data | MySQL, sharded by workspace, then Vitess (since 2017) | Postgres, one database, tenant isolation by row-level security | Same family (SQL). Not NoSQL on either side | Good. Slack explicitly rejected NoSQL to keep the relational model. One Postgres will serve 2 to 25 agents per tenant for a very long time. Slack's sharding story is the "if we ever hit a ceiling" story, not an MVP concern. |
| Tenant isolation | Shard per workspace (physical separation), routing via lookup | RLS on every table in one database | Different | Ours is stronger per query and cheaper to run, but one bug leaks across tenants, which is why we insist on leak tests. Slack's 2020 post says a shard outage hit every workspace on it; we share that blast radius. |
| Messages as stored records | Messages live in MySQL; Channel Servers hold recent history in memory (2023) | Chat message is a ticket comment in Postgres | Different purpose | Matters: for us the database record is the product (ticket, audit, SLA). We cannot treat memory as the primary copy. |
| Guaranteed delivery to side effects | Job queue: Redis, with Kafka as a durable buffer in front after a Redis memory outage (2017) | Transactional outbox in Postgres feeding BullMQ on Valkey | Different, same principle | Our outbox is the safer design for a small team: the event is written in the same database transaction as the message, so it cannot be lost. Slack's lesson (a full Redis stopped all enqueues) supports our choice of not trusting Redis alone, and suggests we set Valkey memory limits and alarms. |
| Ordering | Not published in sources I found | Per-chat sequence number, gap-free, given inside the write transaction (ADR 0010) | Cannot compare | Ours is explicit and checkable. Do not assume Slack has anything to teach here. |
| Delivery acknowledgement and catch-up | Not published for Slack's own clients. Developer API has no documented replay (developer reports) | Ack after commit; clients fill gaps by asking for "after number k" (ADR 0010); socket state recovery is off for the MVP (ADR 0009) | Different | Ours is stronger and fits a support product where a lost customer message is a failure. |
| Presence | In-memory Presence Servers; clients subscribe only to users in view (2017, 2023) | Leases in Valkey: a socket renews a 90 s lease; "connected" means lease not expired (ADR 0011) | Similar idea (in-memory, expiry based) | Fine. Slack's one transferable lesson is to avoid broadcasting every presence change; our design publishes on a tick, which is similar in spirit. |
| Cache | Edge cache (Flannel); Memcached not verified | Valkey, used for leases, streams and queues, not as a data cache | Different | No action. |
| Search | Solr (Slack's own post; date unconfirmed) | Postgres full-text search plus pg_trgm | Different | Reasonable. Row-level security applies to search automatically, and there is no second copy of personal data. Slack needs a separate engine at its volume; we do not. |
| Job queue | Redis then Kafka + Redis, Go relays | BullMQ on Valkey, fed by outbox | Same family at small scale | Good for us; Kafka is unjustified at our scale. |
| Language and runtime | Hack on HHVM web tier; Java real-time servers; Go relays | Node 26 and TypeScript everywhere | Different | Reasonable. One language across API, worker, widget and shared Zod schemas is a real saving for a small team and for agent-written code. Slack's mix is a result of history and scale. |
| Scale | Millions of simultaneous connections (4M to 5M in 2017), 2.3M DB queries per second (2020) | Target: hundreds to low thousands of connections on one Mac mini, then one small cloud server | Very different | Our design needs to be correct first, then merely adequate. k6 load test in P6 will tell us our real ceiling. |

## 3. Lessons worth taking

1. **Slack chose SQL and stayed there.** In 2020 they published why they would not move to NoSQL or
   NewSQL. This supports Postgres as our source of truth, with no need for a second store.
2. **A queue backed only by Redis can stop the whole product.** Slack's job queue stopped accepting
   work when Redis filled up (2017). Our outbox sits in Postgres first, which avoids that failure mode.
   Still worth doing: memory limit, eviction policy that never drops queue keys, and an alert on Valkey
   memory. Also keep SeaweedFS and Valkey backed up (already in the INFRA plan).
3. **Reconnect storms are real.** Flannel exists largely so that a mass reconnect does not overload the
   back end. Our version: the client reconnects with random backoff (ADR 0009 already mentions backoff
   on `unavailable`) and a gap read is a cheap indexed query. Worth a test in P6 (all agents reconnect
   after a deploy).
4. **Presence is noisy.** At Slack it was 60% of all events (2017). Cut it by subscribing only to
   what is on screen. For us: publish presence on a tick and only to rooms that need it, as ADR 0011 does.
5. **Do not copy their big-scale machinery.** Channel servers, consistent hashing, edge caches and
   Vitess solve problems we will not have at 2 to 25 agents per tenant. Building them early would be
   cost without benefit. Their later-stage lesson is the useful one: they started with a simple,
   workspace-sharded MySQL and only re-engineered when real load forced it.
6. **Our weak spot is Slack's strong spot: many tenants in one database.** Slack's workspace-sharded
   design gave hard separation and also the "one shard down, all its workspaces down" problem. If we
   ever need to move a large tenant to its own database, the `tenant_id` on every table keeps that door open.
7. **Where we are ahead of what Slack published:** a gap-free per-chat sequence number, acknowledgement
   after commit, and an outbox are not described in Slack's public material. They suit a product where
   a chat message is a ticket record. (This says only that Slack has not published it, not that
   Slack lacks it.)

## 4. Sources

Slack's own sources (fetched this session unless noted):
- Real-time Messaging, Slack Engineering, 11 Apr 2023: https://slack.engineering/real-time-messaging/
- Scaling Datastores at Slack with Vitess, 1 Dec 2020: https://slack.engineering/scaling-datastores-at-slack-with-vitess/
- Flannel: An Application-Level Edge Cache to Make Slack Scale, 31 May 2017 (updated 26 Jun 2020): https://slack.engineering/flannel-an-application-level-edge-cache/
- Scaling Slack's Job Queue, 6 Dec 2017 (updated 25 Jun 2020): https://slack.engineering/scaling-slacks-job-queue/
- "Scaling Slack" talk, Bing Wei, QCon San Francisco 2017, posted on InfoQ 3 Jan 2018: https://www.infoq.com/presentations/slack-scalability
- Hacklang at Slack: A Better PHP, Slack Engineering (date not captured): https://slack.engineering/hacklang-at-slack-a-better-php/
- PHP to Hack at Slack, Scott Sandler, 2019 talk (search result only): https://www.slideshare.net/slideshow/php-to-hack-at-slack/148910693
- Search at Slack, Slack Engineering (search summary only; date not captured): https://slack.engineering/search-at-slack/
- Slack legacy RTM API docs (search result only): https://docs.slack.dev/legacy/legacy-rtm-api/
- Slack Events API docs (search result only): https://api.slack.com/events-api

Our side (repo, `origin/main`, December 2026): `docs/adr/0001-tech-stack.md` (8 Dec 2026),
`docs/adr/0009-realtime-rooms-and-authorisation.md`, `docs/adr/0010-chat-message-sequencing-and-outbox-split.md`,
`docs/adr/0011-presence.md`.

Not verified or not published (do not rely on): Memcached and mcrouter use; Slack's message ordering
guarantees; Slack's own reconnect catch-up protocol; any Slack scale figure newer than April 2023.
