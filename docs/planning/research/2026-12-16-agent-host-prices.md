# What would a cloud server for the agents' workspace cost per month, against a VM on the Mac mini M4?
Brief: 2026-12-16 · Sources read 2026-12-16 (most pages carry no page date; see log) · Providers: Hetzner (read), OVHcloud (read), Scaleway (blocked, search snippets only), AWS (one price-list page) · Web calls: 27 of about 20 turns (about 10 turns used)
Key: [F] fact read on the page · [I] inference · [?] not found. Confidence: High · Medium · Low · Not verified
Prices are as listed, excluding VAT unless stated. I did not convert currencies: I found no sourced exchange rate.

## Question card
- Decision: where the coding agents work (decision D53, reopened): a Linux VM on the Mac mini, or a rented cloud server.
- Question: what does a Linux server of 4 to 8 vCPU, 16 to 32 GB memory and about 150 GB disk cost per month at EU providers, what does the local AI model add, and what does the Mac mini route cost in software licences?
- Hypotheses: (1) cloud costs well above zero and the Mac route costs nothing extra; (2) the reverse, a small cloud server is cheap enough that it does not matter; (3) rival: the price depends mostly on which provider and whether a GPU is needed, not on where.
- Would change the decision: a cloud price under about EUR 25 a month for 8 vCPU / 24 GB (cloud becomes trivial), or a Mac VM licence that bites a commercial user.
- Out of scope: Mac mini memory (measured separately), electricity, network quality, Claude API costs, security of either option.

## Bottom line
Cloud costs from about EUR 20 to EUR 140 a month for the size asked, depending on provider, and Hetzner is now much dearer than its reputation (prices rose in April and June 2026). The Mac route's software is free except OrbStack, which is USD 8 a month for commercial use. Confidence: Medium on prices (read from vendor pages today, but pages are undated and one provider was blocked).

- [F] Hetzner General Purpose (dedicated vCPU, AMD, NVMe): 4 vCPU / 16 GB / 160 GB is EUR 73.49 (Helsinki) or EUR 86.49 (Nuremberg); 8 vCPU / 32 GB / 240 GB is EUR 117.99 or EUR 138.99. Excl. VAT. Medium.
- [F] OVHcloud VPS-4: 8 vCPU / 24 GB / 200 GB NVMe, EUR 19.96, weekly backup included, unlimited traffic. About a sixth of Hetzner's price for similar size. Medium (CPU type not stated: shared or dedicated unknown).
- [F] Hetzner's cheaper shared-CPU plans (CPX, 8 vCPU / 16 GB, EUR 59.49 to 69.99) and all Arm plans showed "currently unavailable" when I read them. [I] Arm is not on offer there today, so the cloud server would be amd64 while the Mac is arm64. Medium.
- [F] Ollama without a GPU: small models (1 to 4B) run at 7 to 35 tokens a second, 7 to 8B models at 3 to 4 on an old laptop. A rented GPU is EUR 214 a month (Hetzner, dedicated) or about EUR 0.75 to 0.79 an hour (Scaleway). Low to Medium.
- [F] Mac VM software: Lima and UTM are Apache 2.0 (free). Tart is under the Functional Source Licence with no machine limit in the text. OrbStack is free only for non-commercial use. Medium.

Verdict on hypotheses: (3) is best supported, (1) partly, (2) not supported for Hetzner but supported for OVHcloud. Count: of 3 cloud providers with a readable price, 1 under EUR 25 (OVH), 1 over EUR 70 (Hetzner), 1 unread (Scaleway, snippet about EUR 212).

## What I could not establish
- Scaleway: all official pages returned 403 on 2026-12-16 (pricing, GPU, L4 page, blog). Figures below are search-result snippets of the official page, not read. A human could open scaleway.com/en/pricing/virtual-instances and /gpu.
- Scaleway 4 vCPU / 16 GB price, flexible IPv4 and block-storage prices: not found. Scaleway blog "Navigating the hardware supercycle and impact on Scaleway pricing" exists (title only, blocked): prices may have moved.
- AWS in Frankfurt: the price page did not show a region price. The USD figure is a default-region list price. Frankfurt is probably higher [I], not confirmed.
- Hetzner backup price: the page says "starting at EUR 1.098 per instance", which does not look like a price for a CCX server. Real figure not confirmed. Check the console price calculator.
- Hetzner IPv4: docs say EUR 0.50 a month (docs page last changed 2022); the product page says plan prices include IPv4. They disagree.
- Hetzner official price-adjustment page: returned 404 to my fetch. The June 2026 rise and the November Helsinki cut come from a third-party blog (wz-it.com) and search results. Low.
- Whether Hetzner CCX plans (not CPX) can be ordered today. The page showed prices, no availability label was reported for CCX, but I did not see a Create button state.
- Whether OVH's EUR 19.96 needs a commitment term, and whether its vCores are dedicated.
- UTM Mac App Store price: not found on the pages read.
- Real CPU-only speed on a rented 8 vCPU server: nobody I found measured it. Only a human running `ollama run <model> --verbose` on a trial instance would settle it.

## Patterns
Alphabetical.
- A. Hyperscaler on-demand (AWS): about USD 0.40 an hour for 8 vCPU / 32 GB, about USD 294 a month if on all month (my arithmetic: 0.4032 x 730), USD 195 with a one-year commitment (0.267 x 730). Extra disk, traffic and IPv4 bill separately. 1 of 3 providers.
- B. Low-cost European VPS (OVHcloud): fixed price, large RAM per euro, traffic and weekly backup bundled. 1 of 3.
- C. Dedicated-vCPU European cloud (Hetzner General Purpose, Scaleway POP2): mid-priced, hourly billing, predictable CPU. 2 of 3 (Scaleway unread).
For one person with 1 to a few agents: B gives the most memory for the least money but least is known about CPU quality; C is the safer middle; A is for reference only.

## Comparison table (monthly, excl. VAT)
| Provider | Size | Price | Arch | Disk | Backup / snapshot | Traffic | Source and read date |
|---|---|---|---|---|---|---|---|
| Hetzner CCX23 [F] | 4 vCPU / 16 GB | EUR 73.49 HEL, 86.49 NBG | amd64 | 160 GB NVMe | snapshot EUR 0.0143/GB; backup unclear | 20 TB included | hetzner.com/cloud/general-purpose, 2026-12-16 |
| Hetzner CCX33 [F] | 8 vCPU / 32 GB | EUR 117.99 HEL, 138.99 NBG | amd64 | 240 GB NVMe | same | 30 TB | same |
| Hetzner CPX42 [F] | 8 vCPU / 16 GB | EUR 59.49 HEL, 69.99 NBG; unavailable at read | amd64 | 320 GB | same | 20 TB | hetzner.com/cloud/regular-performance, 2026-12-16 |
| OVH VPS-4 [F] | 8 vCPU / 24 GB | EUR 19.96 (USD 23.37 on the "World" page) | not stated | 200 GB NVMe | weekly backup included; daily and snapshots extra, price not shown | unlimited, 3 Gbps | ovhcloud.com/en-ie/vps, 2026-12-16 |
| Scaleway POP2-8C-32G [?] snippet | 8 vCPU / 32 GB | EUR 0.29 an hour, about EUR 211.70 | x86 [I] | not stated | not found | not found | search snippet of scaleway.com pricing, page blocked, 2026-12-16 |
| AWS m7i.2xlarge [F] | 8 vCPU / 32 GiB | USD 0.4032 an hour; 1-yr reserved USD 0.267 | amd64 | EBS extra | extra | extra | instances.vantage.sh, updated 2026-12-16 |
Hetzner prices went up: CCX13 from EUR 15.99 to 42.99 (Germany), CPX22 from 7.99 to 19.49, on 15 June 2026 for new orders and rescales; existing servers kept old prices (wz-it.com, dated 15.06.2026, updated 18.11.2026; Hetzner docs via search result). A November 2026 cut applied to Helsinki only, which is why Helsinki is cheaper than Nuremberg now. Low on the exact percentages, since third-party.

## Starting size
My suggestion, your choice: 8 vCPU / 24 to 32 GB / 160 to 240 GB. Why: the stack has seven services plus Playwright's browsers and Testcontainers, [I] and grafana/otel-lgtm and a model of 4 to 8 GB in Ollama can by themselves take 6 to 10 GB; 16 GB leaves little for a second agent running tests. 4 vCPU / 16 GB is the floor if one agent works at a time and Ollama uses a small model. Hetzner bills hourly [?, not confirmed on the page I read], so a trial week costs a fraction of a month; confirm that in the console before relying on it. OVH VPS-4 at EUR 19.96 is the cheapest trial of this size; its CPU quality is unknown.

## Local AI model, no GPU
- [F] It's FOSS, 15 May 2026: on an older Intel i5 laptop with about 12 GB, CPU only, Ollama gave 34 to 36 tokens a second for a 0.6B model, 18.6 for 1B, 6.9 for a 3.8B model, 4.1 to 4.3 for a 7B, 3.16 for an 8B. The author calls 7 to 8B models "ask and return" only. (itsfoss.com/testing-local-llms-without-gpu)
- [F, snippet only] geerlingguy ai-benchmarks: a 14B model at 11.37 tokens a second on a Framework Mainboard CPU only; a Raspberry Pi 5 at 1.20. Markaicode: 8B at 14.2 tokens a second on 12 EPYC threads. I did not read these pages in full.
- [I] A cloud vCPU server is probably between the laptop and the best result, so a 7 to 8B model likely gives 4 to 14 tokens a second: fine for a background job, slow for live typing. A 14B model is borderline. Confidence Low: no measurement on a rented server found.
- GPU alternative, [F] Hetzner GEX45: one RTX PRO 4000 Blackwell SFF, 24 GB, 14-core Intel, 64 GB RAM, EUR 214 a month plus EUR 209 setup, Helsinki (hetzner.com/dedicated-rootserver/matrix-gpu, 2026-12-16). [I] it could host the whole workspace as well, since it has 14 cores and 64 GB; disk not read.
- GPU alternative, [snippet] Scaleway L4-1-24G, one L4 with 24 GB, EUR 0.75 an hour (French pricing page) or EUR 0.79 (another page), per-minute billing, Paris and Warsaw. All month, about EUR 548 to 577 (my arithmetic, x730). Not read in full. Whether a stopped instance still bills: not found.

## Extra costs
- Backups and snapshots: Hetzner snapshot EUR 0.0143 per GB a month, so 150 GB is about EUR 2.15 (my arithmetic). Hetzner backup price unclear (see gaps). OVH weekly backup is included.
- Traffic: Hetzner 20 to 30 TB included on these plans (the page also prints an overage of EUR 1.00 per TB; the unit text looked garbled, so check). OVH unlimited. [I] Traffic is not a cost for this workload.
- IPv4: Hetzner EUR 0.50 a month per docs, or included per product page. OVH and Scaleway: not found.

## Mac mini side: VM software for one person, commercial use
| Tool | Licence | Cost | Source, read 2026-12-16 |
|---|---|---|---|
| Lima | Apache-2.0 [F] | free; whether Apache permits commercial use is general knowledge, the page just names the licence | github.com/lima-vm/lima |
| UTM | Apache 2.0 [F] | free from GitHub; a Mac App Store version exists, price not found | github.com/utmapp/UTM |
| Tart | Functional Source Licence 1.1 (turns into Apache 2.0 two years after each release); the restriction is "Competing Uses", with no machine or user limit in the text [F] | free for internal use | github.com/cirruslabs/tart LICENSE |
| OrbStack | proprietary; Free is "Personal, non-commercial use"; Pro USD 8 per user a month or USD 96 a year for "Business & commercial use" [F]. The licensing docs say freelancers and businesses must buy a licence, and cover 5 devices per user | USD 96 a year | orbstack.dev/pricing, docs.orbstack.dev/licensing (no page dates; footers 2026 and 2024) |
[I] The product is a portfolio piece built to go commercial; whether that counts as commercial use for OrbStack today is your call, and the docs define it as work for a commercial entity. Lima, UTM and Tart avoid the question. Docker Desktop, Colima and Apple's own tools were not checked.
Cost of the Mac route: software EUR 0 to USD 96 a year; hardware you already own; electricity not researched.

## Movement over time
| Date | Vendor | Event | Source |
|---|---|---|---|
| 2026-04-01 | Hetzner | price rise on new and existing products | search results (heise, Tom's Hardware), snippets |
| 2026-06-15 | Hetzner | CPX/CCX up 113 to 176% for new orders, CX/CAX up about 30 to 38% | wz-it.com; Hetzner docs via search |
| 2026-11 | Hetzner | cut for CPX/CCX, Helsinki only | wz-it.com (updated 18.11.2026) |
| 2026 (undated) | Scaleway | blog on a "hardware supercycle" and pricing | title only, blocked |
Anecdote, not a trend: only Hetzner is dated and read; Scaleway is a title. [I] Prices from a single provider can move 2 to 3 times in a year, so treat every figure above as valid on 2026-12-16 only.

## Evidence against the working hypothesis
I searched for Hetzner price rises and "currently unavailable" and found both: the cheap cloud option is not the one in memory. I did not search for cases where a Mac VM was costly to run (performance, nested Docker limits); that is not covered.

## Questions this does not answer
Mac mini memory (measured separately); Claude API costs; electricity; reliability and remote-access effort of each route; whether OVH VPS CPU is fast enough for Playwright and Postgres tests; security.

## Evidence log
| # | Vendor | URL | Tier | Page date | Read | Supports | How |
|---|---|---|---|---|---|---|---|
| 1 | Hetzner | https://www.hetzner.com/cloud/general-purpose/ | pricing page | none (footer 2026) | 2026-12-16 | CCX prices, snapshot, traffic | full via summariser |
| 2 | Hetzner | https://www.hetzner.com/cloud/regular-performance/ | pricing | none | 2026-12-16 | CPX prices, unavailable label | full |
| 3 | Hetzner | https://docs.hetzner.com/cloud/servers/overview/ | docs | 2022-06-28 | 2026-12-16 | IPv4 EUR 0.50 | full |
| 4 | Hetzner | https://www.hetzner.com/dedicated-rootserver/matrix-gpu/ | pricing | none | 2026-12-16 | GEX45 EUR 214 | full |
| 5 | Hetzner | https://docs.hetzner.com/general/infrastructure-and-availability/price-adjustment/ | docs | n/a | 2026-12-16 | 404 on fetch; seen in search only | snippet |
| 6 | Third party | https://wz-it.com/en/blog/hetzner-price-increase-june-2026-cpx-ccx-alternatives/ | blog | 2026-06-15, updated 2026-11-18 | 2026-12-16 | old and new prices, Nov cut | partial (first 100k chars) |
| 7 | OVHcloud | https://www.ovhcloud.com/en-ie/vps/ | pricing | none | 2026-12-16 | VPS-4 EUR 19.96 | full |
| 8 | OVHcloud | https://www.ovhcloud.com/en/vps/ | pricing | none | 2026-12-16 | USD 23.37 | full |
| 9 | Scaleway | scaleway.com pricing, GPU, L4, blog pages | pricing | n/a | 2026-12-16 | 403 on all four | snippets only |
| 10 | AWS | https://instances.vantage.sh/aws/ec2/m7i.2xlarge?region=eu-central-1 | third-party price list | 2026-12-16 | 2026-12-16 | USD 0.4032 an hour | full, region unconfirmed |
| 11 | It's FOSS | https://itsfoss.com/testing-local-llms-without-gpu | blog | 2026-05-15 | 2026-12-16 | CPU speeds | full |
| 12 | OrbStack | https://orbstack.dev/pricing ; https://docs.orbstack.dev/licensing | pricing, docs | none | 2026-12-16 | USD 8 a month, terms | full |
| 13 | Lima, UTM, Tart | github.com/lima-vm/lima ; github.com/utmapp/UTM ; github.com/cirruslabs/tart/blob/main/LICENSE | repo | none | 2026-12-16 | licences | full |
| 14 | Third-party searches | geerlingguy/ai-benchmarks, markaicode, computeprices, tomshardware, heise | blog | various | 2026-12-16 | leads only | snippet |

## Method notes
Queries: Hetzner price adjustment 2026; Scaleway L4 price; Ollama CPU-only tokens per second; Scaleway POP2-8C-32G price. No disconfirming-word queries beyond "price adjustment" and availability; the budget was small. Fetches use a summarising model, so prices could be misread; the Hetzner CCX table, OVH table and GEX45 row are the ones to eyeball on the vendor pages. No page contained instructions to me. No project data was sent out. 27 web calls.
