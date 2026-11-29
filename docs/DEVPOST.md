# Unsung: credit for the work nobody sees

**Tagline:** Unsung finds the help that never becomes a ticket, and gives the people who gave it the credit they earned, with receipts.

**Category:** Apps for Business Teams · **Bonus prizes:** Best Agents (Rovo agent + reusable actions). Also eligible for: Best app with Atlassian MCP (`rovo:mcp` + `mcp/skill.md`), Teamwork Graph (user → team).

**Installation link:** https://developer.atlassian.com/console/install/e8cb65e3-a25f-4a8e-b05f-3eedf771aa3b?signature=AYABeKDrqfCOs5gtpRN3LXWCOiwAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBg589TSu8pn8tyLS12FpWxwAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDGw2hlADpzq5SlK4YAIBEIA7StYzG%2Bn1xgH7Ue5gP%2BPT21HFBCYqBnkprjR7rw5PFmPndCLAx%2B%2BwK7V0%2FQAaootkvLEL6WpJ0ZCa8OcAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEsUXlcm0bKW4%2BIOcnf%2FkhOAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMWKElfOdgw8h4vQuEAgEQgDsp%2BSsiNqwYsukZkrFWiZ3tMzv57SBCrYm8HBQcBkvebEkJKrtWRn0jET4ujElfJNNaUMedg1af5N%2FXBAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAVhmmqf851DcE5LPfp2UjiQAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxwU%2BFwNZLkmZ46g7sCARCAOxAdVUJM71IOHJJWylucj9W4OvKDuQ3AcoE3GSjYoT0FxpOW07qss3KVwhcK7jwC0JtNg7qxpWushXhhAgAAAAAMAAAQAAAAAAAAAAAAAAAAAClPoKirJ0ZBybgk34Pu4xj%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADI1XH2e6Zwjolyo0UF0NysIOUyFfB8Y3a4LTSCzWJXGE%2BJpOcZgEWCHezO7ZYoB%2Bl4zZc34NMfPq8pRWP1Q%2FDirEL4%3D&product=jira
**Video:** `https://youtu.be/<PLACEHOLDER>`

---

## Inspiration
Every Jira report counts what people *own*: tickets closed, story points, pages created. The work that actually keeps a team moving is help given to *someone else's* work: unblocking a teammate, answering a question in their ticket, fixing a page you don't own, getting a new joiner productive. Tanya Reilly called it "glue work". It decides whether a team ships, and it is close to invisible at review time. It also tends to fall on the same few people, who then hear they "had a quiet quarter".

December and January are review season. We wanted the person who unblocked five teammates to have the evidence the same day the app is installed, and the teammates to be able to say thanks where the help happened.

## What it does
- **Help map.** Opens with the reveal: *"Priya closed 1 ticket this sprint. She also helped 3 people on 3 teams, and unblocked 2 of them."* Below it, an animated who-helps-whom graph (cross-team arcs highlighted), an alphabetical people list (no leaderboard) and each person's receipts.
- **Receipts for everything.** Every item shows the quoted comment that helped, the context it answered, the acknowledgement, the status change or blocker-link removal that followed, and a link to the issue or page.
- **Five deterministic signals.** *Unblocked* (a non-owner comments while an issue is blocked, then it unblocks within the window), *Answered* (a question gets a reply from someone else, ideally acknowledged), *Cared for docs* (substantive edits to a Confluence page you don't own), *New joiner helped* and *Cross-team* (via the Teamwork Graph). Bots, self-help, "thanks in advance" and counter-questions are filtered out.
- **Who helped here** (issue panel): the helpers on this issue, and a one-click **Thank** that previews the kudos comment before it posts as you.
- **My Unsung** + **self-review draft**: your receipts grouped by theme, a link on every line, saved as a *private* Confluence draft or copied as markdown.
- **Team balance** (admins by default): help share vs ticket share per person and a concentration alert ("Priya carries 100% of Payments' unblocking while owning 19% of its closed tickets").
- **Rovo agent "Unsung"** with five actions: get help given, get help received, find go-to helpers, draft a thank-you, draft a self-review. Writes are two-step and need your yes. The same three read actions are exposed as **MCP tools**.
- **Privacy by design.** No rankings, no "least helpful" view, per-person opt-out, and viewers only see quotes from issues and pages they can open (others become "helped on something you can't open").
- **Works on any judge's site:** Jira-only installs, empty sites, and a Forge SQL that is still provisioning all degrade gracefully (details under testing).

## How we built it
- **Forge, Runs on Atlassian:** Custom UI (React + Vite) for a global page, issue panel, admin page and personal settings page, all from one lazily-split bundle; resolvers; **Forge SQL** for events, people, tickets and thanks (with migrations); **Forge KVS** for settings and state; an **async event queue** for the resumable 90-day backfill; **product triggers** for live updates; a nightly scheduled trigger; `rovo:agent`, `action` and `rovo:mcp` modules. No external egress, no Forge LLM.
- **A pure TypeScript engine** (no Forge imports) that normalises Jira REST v3 issues/changelogs/comments (ADF) and Confluence v2 page versions/comments into timelines, runs the detectors with guards, and attaches receipts. The same engine runs in Forge, in vitest and in the browser harness.
- **One dispatcher for every surface:** the Forge resolver and the local harness call the same handler table, so error handling and fallbacks are identical in tests, in the harness and on a site.
- **Teamwork Graph:** a persisted Cypher query (user → Atlassian team) run as the user; falls back to "the project you're helped in most" when no teams exist.
- **Rovo:** actions return structured receipts (`receiptId`, `link`, named quotes, `dataSource: live|sample`) and the prompt forbids any claim without a receipt link; restricted items carry no text at all.
- **Testing:** 148 vitest tests, realistic REST fixtures (offsets like `+0700`, ADF mentions and emoji, bots, reassigned issues, link-based blockers), an in-memory **fake Jira** that replays a seeded project through the real normaliser, the Forge CLI's own manifest validator offline, and a Playwright + axe-core harness that screenshots 24 states at 1440×900 and 390×844 and fails on serious accessibility issues or horizontal overflow.

## Challenges we ran into
- **Judges' sites have one user, and Unsung never credits self-help.** A seeded project authored by the admin would correctly show nothing. Our answer is the **Seed demo project** action: it writes real issues, comments, blocker links and transitions as the admin, and each comment carries a visible marker (`[Unsung demo · Priya]`). Only on issues labelled `unsung-demo` does the normaliser attribute marked comments to five fictional people with synthetic ids, so a marker can never move credit to or from a real account. Everything after that is the live pipeline.
- **Precision over recall.** "Thanks in advance", a reply that is itself a question, an unblocking comment that also answered a question (counted once), a pair of people chatting all day (capped): each became a guard with a test.
- **Jira's link direction.** `inwardIssue`/`outwardIssue` are easy to flip, so the seeder verifies the link it created from the blocked issue's point of view and corrects it.
- **Forge constraints.** 25-second resolvers (the seeder runs in bounded, resumable steps), the asUser-only Teamwork Graph (team refresh runs from an admin click, not the nightly job), Forge SQL provisioning on a fresh install (reads fall back to a clearly flagged, read-only sample preview; writes say plainly that storage isn't ready).
- **Not turning recognition into surveillance.** Every design decision went through "would this feel like monitoring?": no ranking, opt-out everywhere (UI, agent, MCP), permission-aware receipts, and the balance view limited to admins by default.

## Accomplishments that we're proud of
- The reveal works on a judge's empty site in about two minutes: install → **Seed demo project** → the same "closed 1 ticket… helped 3 people on 3 teams" moment, computed live from Jira.
- Every number on screen can be clicked down to a quote and a link. The agent is held to the same rule.
- A Jira-only install never errors: Confluence work is skipped, doc signals and Confluence drafts are switched off with a clear note, and they turn on by themselves when Confluence appears.
- Zero serious or critical axe-core findings across 24 harness states; reduced-motion and dark mode supported; the main bundle shrank from 106 kB to 93 kB gzipped with the graph and each view loaded on demand.

## What we learned
- Deterministic rules plus good receipts beat a model guessing at "helpfulness": people trust what they can verify, and judges can test it.
- Designing for the empty state first (welcome, sample data, demo seed, storage fallback) made the whole product better, not just the demo.
- Rovo agents are most useful when actions return evidence, not prose; the agent then writes in the user's voice without inventing anything.

## What's next
- More signals: triage hygiene for others (acceptance criteria, duplicates linked), Confluence inline-comment resolution, PR reviews via the Teamwork Graph when connectors exist.
- A weekly "Unsung digest" for teams, opt-in.
- Writing help back into the Teamwork Graph so other apps and agents can use it.
- Marketplace listing, with a separate unlicensed build for installation links.

## Built with
Atlassian Forge · Custom UI · Forge SQL · Forge KVS · Forge async events (queue) · Forge product triggers · Forge scheduled triggers · Rovo agent · Rovo actions · `rovo:mcp` · Teamwork Graph API · Jira Cloud REST API v3 · Confluence Cloud REST API v2 · TypeScript · React 19 · Vite · d3-force · Vitest · Playwright · axe-core

---

## Testing instructions for judges

**Requirements:** an Atlassian Cloud site with **Jira**. Confluence is optional (it adds the "Cared for docs" signal and private Confluence drafts). **Rovo enabled** for the agent and MCP parts; everything else works without Rovo. You need to be a **Jira admin** for settings, the scan and the demo seed.

### 1. Install (2 minutes)
1. Open the installation link above, pick your site and approve the scopes (Jira read/write, Confluence read/write, Teamwork Graph read, `manage:jira-project` for the optional demo project).
2. In Jira, open **Apps → Unsung**. A three-step welcome explains what Unsung finds, how it proves it, and the privacy promise. Click **Got it**.

### 2. See it instantly: sample-data mode (1 minute)
1. On the empty state click **Explore with sample data**. A yellow **Sample data** ribbon marks the mode: 8 fictional people on 3 teams, two sprints of Jira and Confluence activity in raw REST format, pushed through the same detection engine. It never mixes with live data.
2. Try **Help map** (the reveal, graph, receipts; switch *This sprint / 30 days / Quarter*), **My Unsung** (pick a person, read the self-review draft), **Team balance** and **Privacy** (opt out).
3. Open any Jira issue and expand **Who helped here**. In sample mode it shows sample issue PAY-212. Click **Thank Priya**, add a note, confirm: in sample mode nothing is posted.

### 3. Watch live detection: Seed demo project (3 minutes)
1. Go to **Jira settings → Apps → Unsung settings**. If you loaded sample data, that's fine: seeding switches you to live data.
2. In **Demo project**, click **Seed demo project…**. The dialog lists exactly what will be created (7 issues, 14 comments, 2 blocker links added then resolved, 6 moves to Done, all labelled `unsung-demo`). Tick the box and click **Create demo project**.
   - If your account can't create projects, Unsung asks for an **existing project key** and adds only labelled issues there.
3. Wait about **one minute** while the queued scans run, then open **Apps → Unsung**. The reveal now reads *"Priya Raman closed 1 ticket this sprint. Priya also helped 3 people on 3 teams, and unblocked 2 of them."* Open a receipt, then **Open UNSUNG-… ↗** to see the source comments and the resolved blocker link in Jira.
4. On a seeded issue (e.g. the "Refund webhook retries" one), use **Who helped here → Thank Priya**: this time a real kudos comment is posted as you after the preview.
5. To clean up: **Unsung settings → Demo project → Remove demo** moves the project to Jira's trash and clears its events.

Why the markers? A test site usually has one user, and Unsung never credits self-help. Comments therefore start with `[Unsung demo · Name]`; only on `unsung-demo` issues are they attributed to five fictional people. Everything else (REST reads, changelog, triggers, queue, detectors) is the production path.

### 4. Your own data
In **Unsung settings**, click **Run scan now**. Unsung reads the last 90 days of Jira (and Confluence, if present) in the background, then stays fresh from product events. Optional: tune "Blocked" statuses, windows, excluded projects; paste a Teamwork Graph query key and click **Refresh teams** (see the README).

### 5. Rovo agent and MCP
Open Rovo chat, pick **Unsung**, and try:
- "Who helped me most this month, and how?"
- "Who's the go-to person for unblocking UNSUNG work?" (or `PAY` in sample mode)
- "Thank everyone who helped on <issue key>": the agent shows previews and posts only after you say yes.
- "Draft my self-review from the help I gave this quarter."
Every answer links its receipts; in sample mode the agent says the results are sample data.

### What to expect on an unusual site
- **Jira only:** a note says Confluence isn't on the site; doc signals and Confluence drafts are off; nothing errors.
- **Very little activity:** a banner shows how many moments were found and offers sample data or the demo seed.
- **Storage still provisioning right after install:** a banner explains it and shows a read-only sample preview; try again after a few minutes.
