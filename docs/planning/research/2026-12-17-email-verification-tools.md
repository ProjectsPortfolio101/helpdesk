# Email verification tools for sign-up: which one, or none (decision D67)

Read 17 Dec 2026 by the product-researcher agent. Public file: no personal data, no real addresses. Labels: [F] fact from a page I read (full, or the part named); [I] my inference; [O] opinion, attributed; [?] not found, with where I looked. Confidence: high / medium / low. Prices are USD unless stated and are "as shown on the page on 17 Dec 2026"; none of the pricing pages carries a date, so treat them as ageing until re-read.

## 1. Summary

- Any of these tools can say "this mailbox seems to exist". None can say "this mailbox belongs to the person typing". Only the confirmation link proves that. [F+I, high]
- All of them return a "cannot tell" answer (unknown, catch-all, risky, or a MEDIUM or LOW confidence) for a real share of addresses, mainly company domains behind mail filters and Microsoft and Yahoo mailboxes. No independent test I found gives that share per provider. [medium]
- Shortlist: Bouncer (Poland, EU servers, $8 per 1,000 checks), ZeroBounce (US, EU-only endpoint, strongest paperwork, about $27 to $39 minimum purchase) and Amazon SES email validation (AWS, $10 per 1,000, no new supplier if SES is used later). [medium]
- My recommendation is Bouncer, subject to two written answers from the vendor (section 7). Kickbox could not be read, so it is not covered.
- Sensible rule for every tool: refuse only on a clear "invalid"; on "cannot tell", a timeout or an error, let the person continue to the confirmation link. [O, mine]

## 2. Comparison table

Tools read: ZeroBounce, Bouncer, Emailable, NeverBounce (docs only; pricing and privacy pages blocked), Hunter, Mailgun, Amazon SES. Dropped: Kickbox (kickbox.com, docs.kickbox.com and web.archive.org all refused my fetch tool on 17 Dec, so nothing primary read: "not covered"); MillionVerifier (real-time docs page names no endpoint, no result list, no privacy or DPA page found, third-party prices disagree: weak, dropped). No stronger EU or UK candidate turned up; Bouncer is the EU one. Not checked: Verifalia, Clearout, Debounce.

**A. API and price**

| Tool | Real-time single check; timeout | 1,000 / month | 10,000 / month | Free; minimum; expiry | Source date |
|---|---|---|---|---|---|
| ZeroBounce | Yes. `timeout` 3 to 60 s, default 30; on timeout returns unknown/greylisted [F] | Pay-as-you-go $0.0138 per credit, minimum 2,000 credits; FAQ says $39 for 2,000; the two figures disagree [F] | Not listed. Arithmetic at the page rate: about $138 [I]. ZeroBounce ONE $99/month, 10,000 minimum [F] | 100 free per month; credits do not expire only with a ONE subscription, otherwise "rules may apply" [F] | pricing page, undated |
| Bouncer | Yes. `timeout` default 10 s, "maximum 30"; 1,000 requests a minute [F] | $8 (1,000 credits, minimum purchase) [F] | $60 [F] | 100 free; on-demand credits "never expire" [F] | pricing page, undated |
| Emailable | Yes. `timeout` min 2, max 10, default 5 s [F] | Minimum pack 5,000 for $38 ($0.0076 each), so $7.60 per 1,000 equivalent [F+I] | 10,000 pack shown without a price; about $76 at the same rate [I] | 250 free; credits "never expire" [F] | pricing page, undated |
| NeverBounce | Yes (`/v4.2/single/check`, `timeout` parameter, default not stated); returns unknown when it is reached [F] | About $8 per 1,000 [?]: third-party blogs only; neverbounce.com/pricing refused (HTTP 403) | About $80 [?] | Not found | API ref undated |
| Hunter | Yes. Waits 20 s, then returns HTTP 202 to poll; 10 requests a second [F] | Each check costs 0.5 credit. Free plan 50 credits = 100 checks; Starter £41/month (£28 billed yearly) = 4,000 checks [F] | Growth £125/month (£87 yearly) = 20,000 checks [F] | Credits reset monthly, no rollover. Which plans include the API: not confirmed [?] | pricing page, undated |
| Mailgun | Yes (`GET /v4/address/validate`); latency not documented [?] | Add-on from $1.20 per 100 on Basic ($15/month) = about $27 [F+I]; Scale ($90/month) includes 5,000 | Scale: $90 + 5,000 more at $0.80 per 100 = about $130 [I]; Mailgun's help page says the billing page is final | No free allowance found; needs a Mailgun sending plan | pricing 17 Dec 2026; help page undated |
| Amazon SES | Yes (`GetEmailAddressInsights`); latency not documented; HTTP 429 when throttled [F] | $0.01 per check = $10; no free tier on pay-as-you-go [F] | $100; Pro plan includes 2,500 a month, Enterprise 5,000 [F] | None; no minimum; no credits | launched 18 Dec 2025 |

**B. Where the data goes**

| Tool | Processing place; company country | DPA published | Retention; deletion | Reuse for the vendor's own purposes |
|---|---|---|---|---|
| ZeroBounce | Frankfurt and New York; EU-only endpoint `api-eu.zerobounce.net`; company US (Nevada address) [F, trust page] | Yes: [EU](https://www.zerobounce.net/docs/about-zerobounce/data-processing-agreement/eu), [UK](https://www.zerobounce.net/docs/about-zerobounce/data-processing-agreement/uk); EU SCCs inside; takes effect on signature, no date | Bulk files: encrypted, 30 days. Real-time API addresses: not found [?]. DPA: delete or return on request or termination | DPA: only on instructions. Terms (revised 5 May 2026): may "cache and store results" and share registration data with marketing partners |
| Bouncer | AWS Frankfurt; "not transferred outside the European Union"; company Bouncer Sp. z o.o., Wrocław, Poland [F, DPA] | Yes: [DPA](https://www.usebouncer.com/el/sendinblue), last updated 15.02.2022 (old) | Up to 60 days, then anonymised and deleted; delete earlier through an API call [F]. Whether real-time inputs follow the same rule: not stated [?] | DPA: only on the customer's behalf; own use not addressed |
| Emailable | Hosting region: not found; company country: not found | Yes: [DPA](https://emailable.com/data-processing-agreement/); sub-processor list at trust.emailable.com, not opened | Single API checks kept 3 or 7 days (you choose); everything gone after 30 days [F] | Terms (26 Feb 2025) licence covers "our legitimate business interests"; DPA not read in full |
| NeverBounce | Not found | Not found | Not found | Not found |
| Hunter | Not found | Not found | Not found | Not found |
| Mailgun | EU API host `api.eu.mailgun.net` exists; whether validation is processed there: not found | A DPA URL exists (mailgun.com/legal/dpa-old); not read | Not found | Not found |
| Amazon SES | Called in the AWS region you pick (docs example uses `--region`); "available in all AWS Regions where SES is available" [F]; AWS is a US company | AWS DPA exists (aws-dpa.pdf, file dated 2023); I could not read its text [?] | Not found for validation requests | Not found |

**C. Testing and certification**

| Tool | Test or sandbox mode with made-up addresses | Certifications |
|---|---|---|
| ZeroBounce | "Sandbox Mode (v2)" exists; its page not read [F, pointer only] | SOC 2 Type 2 since 2022, ISO 27001:2022, EU-US Data Privacy Framework participant (trust page) |
| Bouncer | Not found | None on the pages read; a search summary mentions SOC 2, not confirmed [?] |
| Emailable | Yes: test key plus fixed `@example.com` addresses (`deliverable@`, `undeliverable@`, `risky@`, `unknown@`, `accept-all@`, `slow@`) [F] | FAQ snippet says SOC 2 Type II; not read in full [low] |
| NeverBounce | Not found | Not found |
| Hunter | `test-api-key` returns one fixed dummy answer [F] | Not found |
| Mailgun | Not found | Not found |
| Amazon SES | Not found | Not read on a page [?] |

## 3. What the answers mean

[F, vendor docs] Result sets differ: ZeroBounce `valid, invalid, catch-all, unknown, spamtrap, abuse, do_not_mail` plus 26 sub-reasons (including `greylisted`, `timeout_exceeded`, `possible_typo`); Bouncer and Emailable `deliverable, risky, undeliverable, unknown` (Bouncer adds a per-domain `acceptAll` yes/no/unknown; Emailable an optional accept-all check that "heavily impacts" response time); NeverBounce `valid, invalid, disposable, catchall, unknown` ("unknown: the server cannot be reached"); Hunter `valid, invalid, accept_all, webmail, disposable, unknown`; Mailgun `deliverable, undeliverable, do_not_send, catch_all, unknown` plus a risk level. SES has no named categories: HIGH, MEDIUM or LOW confidence for overall validity and for six checks, one of them `MailboxExists`. So SES gives "cannot tell" only as a lower confidence, not as a label. [I]

How common is "cannot tell"? This is the weakest part of the evidence.
- Vendor: Bouncer's reference says its real-time call "usually" returns 5% more unknown results than its batch call [F, vendor, current]. No vendor page I read gives a share per provider.
- Independent: I found no test that splits results by Gmail, Microsoft 365, Outlook.com, Yahoo or iCloud [?, searched 17 Dec]. Several blogs (vendor or affiliate, so claims, not evidence) say many Microsoft 365 tenants accept every address and Yahoo behaves non-standardly. One blog says Gmail and Outlook either accept everything or give temporary errors to probers; that is one author's view, and other sources suggest Gmail is easier [low]. iCloud: not found.
- Company domains: ZeroBounce and NeverBounce both say mail-security gateways can make real mailboxes look like catch-all or unknown (vendor docs, medium). One vendor-run benchmark puts 15 to 20% of business domains as accept-all; single source, low.
- [I] Plan for 'cannot tell' on a noticeable minority of company sign-ups and a smaller one on big free-mail providers. The right number needs the small test in section 8.

**Can any tool detect an address that exists but belongs to someone else?** No. Every definition I read describes whether the mail server accepts the address (NeverBounce "valid: verified as real address"; SES "mailbox exists and can receive messages"). None of the seven vendors' docs I read describes an owner check, and the method (asking the receiving server) cannot see who owns the mailbox. [F for definitions, I for the conclusion; high]. A typo that lands on a real stranger's mailbox passes every tool. The confirmation link is the only check that catches it.

## 4. Accuracy

- Vendor claims: Kickbox and Emailable are quoted in a review as claiming "99%" and "99%+"; I did not read their own pages. Treat as marketing. [low]
- Independent tests: I found one outside test with a method statement. A 3,000-address test (GeekExtreme, byline 17 Dec 2026) scored ZeroBounce 60.7%, Bouncer 65.4%, Kickbox 67.5% and Hunter 70%. It does not say how the true answer was established, the author concedes Hunter's score "may be flattered", and its affiliate status is not disclosed. [low] A larger catch-all test (Allegrow, 10,000 addresses) was run by a competing vendor that ranks itself first. [vendor claim]
- False "invalid" (a real person refused): no vendor page or test I read publishes a rate. [?] Documented causes: a receiving server answering a temporary error that a tool does not retry (one engineering blog: "naive verifiers mark these as failed; the addresses are fine") and security gateways. [low, one blog]
- Greylisting and timeouts: three vendors turn them into "unknown", not "invalid": Bouncer (`unknown` + `timeout`, with a `retryAfter` time), ZeroBounce (`unknown`/`greylisted` when the timeout is reached), NeverBounce (`unknown`). [F, medium] For Emailable, Hunter, Mailgun and SES the behaviour on a timeout is not stated in the pages I read, apart from Hunter's HTTP 202 "still working" answer.
- [I] Because "invalid" is the only answer worth refusing, the risk to a real person is low, but nobody has measured it. Keep a way through for a refused person (support address).

## 5. How comparable products handle the email typed at sign-up

Read from help-centre articles and search summaries, not by signing up. Confidence low to medium.

| Product | What the person receives | Can a mistyped address be fixed? | Evidence of a mailbox check |
|---|---|---|---|
| Slack | Confirmation code by email when creating a workspace | Account settings, after signing in with a password; fix for a mistyped sign-up address: not found | Not found |
| Zendesk | Verification email; link valid 24 hours; resend needs the help centre active | Yes, in profile, "Edit email", then a new verification email | Not found |
| Freshdesk | Activation email; only the latest link works | Self-service change at sign-up: not found; portals advise signing up again or contacting support | Not found |
| HubSpot | Verification code by email | Only community posts: create a new profile, or ask support to un-bounce the address | Not found |

Intercom: not checked. [I] None of four documents a mailbox check; "not found" is not proof that none runs.

## 6. Terms of use

- ZeroBounce (terms revised 5 May 2026): licence is for "its own internal business purposes"; validating visitor-typed addresses on a sign-up form is not addressed; no opt-in or notice requirement; customer is responsible for legality. The API quickstart says the API "may not be used externally within a third party product, platform, or service" without approval. [F] [I] Our own sign-up is internal use; checks run for tenants' portals may count as external. Ask ZeroBounce.
- Emailable (terms 26 Feb 2025, ageing): "opt-in subscribers only"; the customer represents it has "all necessary consents"; sign-up forms not expressly addressed. [F]
- Bouncer: an Anti-Spam Policy (search summary, page not read in full; the page is old) says verify only addresses whose owners gave verifiable permission, and counts a web sign-up form as that. Accounts can be ended if non-opted-in addresses are verified. [low-medium]
- SES, NeverBounce, Hunter, Mailgun: terms not read. [?]
- None of the terms I read tells the customer what notice or legal basis to use. [I] Our privacy notice should name the checker and say why the address is sent to it; the legal basis is for the privacy review, not for this file.

## 7. Shortlist and recommendation

| | Bouncer | ZeroBounce | Amazon SES validation |
|---|---|---|---|
| Cost at 1,000 / month | $8 | about $27 to $39 minimum buy | $10 |
| Data | EU (Frankfurt), Polish company | EU endpoint, US company, SCCs | Region you choose, US company |
| For | Cheapest clear EU path; no transfer paperwork; credits never expire; delete via API | Most published assurance (SOC 2, ISO, UK and EU DPAs); detailed reasons | No extra supplier if SES sends later; one bill; one DPA |
| Against | DPA dated 2022; certifications unconfirmed; real-time retention unstated; no test mode found | US company; 2,000 minimum; "external use" clause; real-time retention unstated | Newest (Dec 2025); only HIGH/MEDIUM/LOW, no catch-all label; no test mode, latency or retention documented |
| Cannot tell | `unknown`, `risky` | `unknown`, `catch-all` | MEDIUM or LOW |

**Researcher's view (opinion):** Bouncer first. It fits the EU-data target with the least paperwork and the lowest price. Before signing, ask Bouncer in writing (a) whether real-time check addresses are kept and for how long, and (b) which certifications it holds, and ask for a DPA newer than 2022. If either answer is poor, pick ZeroBounce through the EU endpoint. SES is the choice if you would rather add no new supplier. [O] What would change it: a Bouncer answer that real-time addresses are kept long or reused; a hands-on test in which one tool returns far fewer unknowns; or SES publishing latency, retention and a test mode. Today Postmark sends the confirmation, so SES validation would add an AWS account before SES sends anything. [I]

## 8. Gaps

- Kickbox: not covered (fetch blocked). NeverBounce pricing, privacy and DPA: blocked (403). A human can open both sites.
- Real-time retention is unstated for ZeroBounce, Bouncer and SES. Settle by email to each vendor's data-protection contact.
- Share of "cannot tell" by provider: no independent figure. Settle with a hands-on test: with a free tier (Bouncer 100, Emailable 250, ZeroBounce 100 a month) check about 20 mailboxes you own at Gmail, Outlook.com, Microsoft 365, Yahoo and iCloud, plus an invented address at each. Never use anyone else's address.
- Hunter, Emailable and Mailgun hosting regions; Hunter's terms; AWS DPA text and SES validation retention.
- Sign-up flows (section 5) come from help pages and search summaries, not from a live sign-up.
- Pricing pages carry no date; ZeroBounce's own page and FAQ disagree.

## 9. Sources (all read 17 Dec 2026; "page date" as shown)

1. Bouncer pricing https://www.usebouncer.com/pricing/ (undated, footer 2026)
2. Bouncer real-time API reference https://docs.usebouncer.com/api-reference/real-time/verify-email (undated)
3. Bouncer DPA https://www.usebouncer.com/el/sendinblue (15.02.2022); real-time page https://www.usebouncer.com/real-time-email-validation/ (undated, vendor claims); Anti-Spam Policy via search summary https://www.usebouncer.com/anti-spam-policy/
4. ZeroBounce pricing https://www.zerobounce.net/email-validation-pricing/ ; validate API https://www.zerobounce.net/docs/email-validation-api-quickstart/v2-validate-emails/ ; quickstart https://www.zerobounce.net/docs/email-validation-api-quickstart/ ; trust page https://www.zerobounce.net/trust ; EU DPA (above); storage FAQ https://www.zerobounce.net/docs/frequently-asked-questions/data-security-and-privacy/are-my-emails-stored-after-verification ; terms https://www.zerobounce.net/terms-of-use (revised 5 May 2026). Others undated.
5. Emailable pricing https://emailable.com/pricing ; API https://emailable.com/docs/api/emails/ ; retention https://emailable.com/docs/manage-your-account/account/data-retention/ ; terms https://emailable.com/terms-of-service/ (26 Feb 2025); DPA and FAQ via search summary.
6. NeverBounce single check https://developers.neverbounce.com/reference/single-check ; result codes (via search summary) https://www.neverbounce.com/help/result-codes
7. Hunter API https://hunter.io/api-documentation/v2 ; pricing https://hunter.io/pricing (GBP)
8. Mailgun pricing https://www.mailgun.com/pricing.md ; result values https://documentation.mailgun.com/docs/validate/single-valid-ir ; address API https://documentation.mailgun.com/docs/inboxready/api-reference/optimize/validate/get-v4-address-validate ; tiers via search summary of help.mailgun.com
9. Amazon SES https://docs.aws.amazon.com/ses/latest/dg/email-validation.html ; https://docs.aws.amazon.com/ses/latest/dg/email-validation-api.html ; https://docs.aws.amazon.com/ses/latest/APIReference-V2/API_GetEmailAddressInsights.html ; https://aws.amazon.com/ses/pricing/ ; https://aws.amazon.com/about-aws/whats-new/2025/12/amazon-ses-email-validation (18 Dec 2025)
10. Independent or third-party: https://www.geekextreme.com/best-email-checker-2025-tools-tested/ (byline 17 Dec 2026, low); https://dev.to/apa512/theres-no-clean-way-to-verify-an-email-address-heres-what-works-anyway-36bn (May, year not shown); Allegrow benchmark https://www.allegrow.co/knowledge-base/best-email-verification-tools-benchmark (vendor, search summary only)
11. Sign-up flows (search summaries of help pages): https://slack.com/help/articles/206845317-Create-a-Slack-workspace ; https://support.zendesk.com/hc/en-us/articles/4408825520922 ; https://support.freshdesk.com ; HubSpot community posts.

Method note: about 55 searches and fetches, 8 of them refused or empty. Page text that addressed other readers was ignored. No address was submitted anywhere.
