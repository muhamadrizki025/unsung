# Unsung: credit for the work nobody sees

**Tagline:** Priya closed 1 ticket. She also unblocked 2 people on 3 teams. Unsung finds the help that never becomes a ticket, and proves every bit of it with a receipt.

**Category:** **Apps for Business Teams**: for People/HR partners and line managers in review season, and the employees who need evidence for their self-review. · **Bonus prizes:** Best Agents (Rovo agent + a reusable `rovo:skill` + 5 reusable actions). Also eligible for: Best app with Atlassian MCP (`rovo:mcp` + `mcp/skill.md`), Teamwork Graph (Atlassian Teams for cross-team help).

**Installation link:** https://developer.atlassian.com/console/install/e8cb65e3-a25f-4a8e-b05f-3eedf771aa3b?signature=AYABeKDrqfCOs5gtpRN3LXWCOiwAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBg589TSu8pn8tyLS12FpWxwAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDGw2hlADpzq5SlK4YAIBEIA7StYzG%2Bn1xgH7Ue5gP%2BPT21HFBCYqBnkprjR7rw5PFmPndCLAx%2B%2BwK7V0%2FQAaootkvLEL6WpJ0ZCa8OcAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEsUXlcm0bKW4%2BIOcnf%2FkhOAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMWKElfOdgw8h4vQuEAgEQgDsp%2BSsiNqwYsukZkrFWiZ3tMzv57SBCrYm8HBQcBkvebEkJKrtWRn0jET4ujElfJNNaUMedg1af5N%2FXBAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAVhmmqf851DcE5LPfp2UjiQAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxwU%2BFwNZLkmZ46g7sCARCAOxAdVUJM71IOHJJWylucj9W4OvKDuQ3AcoE3GSjYoT0FxpOW07qss3KVwhcK7jwC0JtNg7qxpWushXhhAgAAAAAMAAAQAAAAAAAAAAAAAAAAAClPoKirJ0ZBybgk34Pu4xj%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADI1XH2e6Zwjolyo0UF0NysIOUyFfB8Y3a4LTSCzWJXGE%2BJpOcZgEWCHezO7ZYoB%2Bl4zZc34NMfPq8pRWP1Q%2FDirEL4%3D&product=jira
**Video:** `https://youtu.be/<PLACEHOLDER>`

**Judge quick-start (3 minutes):** Install → Jira settings → Apps → Unsung settings → **Seed demo project…** → wait 1 minute → Apps → Unsung. Full steps are at the end.

---

## Inspiration
Every December someone who spent the quarter unblocking other teams hears that they "had a quiet quarter". The evidence existed: it sat in Jira comments and Confluence history. Nobody could find it in time.

Every Jira report counts what people *own*: tickets closed, story points, pages created. The work that keeps a team moving is help given to *someone else's* work: unblocking a teammate, answering a question in their ticket, fixing a page they don't own, getting a new joiner productive. Tanya Reilly called it "glue work". It tends to fall on the same few people, and it is close to invisible at review time. I wanted the person who unblocked five teammates to have that evidence the day the app is installed, and their teammates to be able to say thanks where the help happened.

## Who it's for
- **Employees:** a self-review drafted from linked evidence in seconds, private until shared.
- **Managers and HR:** see invisible load before burnout and before calibration, with shares only and never a ranking.
- **Not just engineers:** glue work happens in every business team. In the sample, IT unblocks People Ops on a benefits-enrolment bug before a deadline, Support writes the candidate notice HR needed during an outage, and HR answers a new support hire's leave question, each with its receipt.
- **Everyone:** say thanks where the help happened.

Consent comes first: anyone can opt out (in the app, the agent and MCP), receipts only show quotes from issues and pages the viewer can open, and there is no "least helpful" view anywhere.

## What it does
- **Help map.** Opens with the reveal: *"Priya closed 1 ticket this sprint. She also helped 3 people on 3 teams, and unblocked 2 of them."* Below it, an animated who-helps-whom graph (cross-team arcs highlighted), an alphabetical people list (no leaderboard) and each person's receipts.
- **Receipts for everything.** Every item shows the quoted comment that helped, the context it answered, the acknowledgement, the status change or blocker-link removal that followed, and a link to the issue or page.
- **Five deterministic signals.** *Unblocked* (a non-owner's comment while an issue is blocked, followed by the unblock within the window; without the owner's thanks the comment itself must carry help), *Answered* (a question gets a real reply from someone else, ideally acknowledged), *Cared for docs* (substantive edits to a Confluence page you don't own), *New joiner helped*, and *Cross-team* (Atlassian Teams from the Teamwork Graph, with Jira projects as the fallback). Bots, self-help, status pings, "thanks in advance" and counter-questions are filtered out.
- **Who helped here** (issue panel): the helpers on this issue, and a one-click **Thank** that previews the comment before it posts as you. The comment ends with your words; there is no app footer unless an admin turns one on.
- **My Unsung** + **self-review draft**: your receipts grouped by theme, a link on every receipt, saved as a *private* Confluence draft or copied as markdown.
- **Team balance** (admins by default): help share vs ticket share per person and a concentration alert ("Priya carries 100% of Payments' unblocking while owning 19% of its closed tickets").
- **Rovo agent "Unsung"** with five actions (help given, help received, go-to helpers, draft a thank-you, draft a self-review) and a reusable **`rovo:skill`** ("unsung-recognition") that any other agent can add: when to call which action, the receipt rule, and two-step writes. Writes need your yes. The three read actions are also **MCP tools**.
- **Works on any judge's site:** Jira-only installs, empty sites, and a Forge SQL that is still provisioning all degrade gracefully (details under testing).

## How it's built
- **Forge, Runs on Atlassian:** Custom UI (React + Vite) for a global page, issue panel, admin page and personal settings page, from one lazily-split bundle; resolvers; **Forge SQL** for events, people, teams, tickets and thanks (with migrations); **Forge KVS** for settings and per-stream scan state; an **async event queue** for the resumable 90-day backfill; **product triggers** for live updates; a nightly scheduled trigger; `rovo:agent`, `rovo:skill`, `action` and `rovo:mcp` modules. No external egress, no Forge LLM.
- **A pure TypeScript engine** (no Forge imports) that normalises Jira REST v3 issues, changelogs and comments (ADF) and Confluence v2 page versions and comments into timelines, runs the detectors with guards, and attaches receipts. The same engine runs in Forge, in vitest and in the browser harness.
- **Measured, not guessed:** a seeded generator writes 400-thread splits from 20 scenarios (honest help of each kind, and noise: "thanks in advance", counter-questions, self-answers, bot replies, small talk, status pings, "no idea, ask Legal", "I'll get back to you", "I'm also blocked", owner and bot page edits), in English and Indonesian with Javanese and Sundanese thanks, using a cast separate from the sample data. On the **blind held-out split** (wording written after every fix, run once): precision **0.84**, recall **0.86**, **38 false credits on 184 noise-only threads** (Unblocked 0.93 / 0.89, Answered 0.70 / 0.77, Cared for docs 1.00 / 1.00). Answered is the weak signal and I say so; every credit is a receipt with its quote and a one-click **Not help?**. The doc also shows the round where my fixes improved the dev split and made the held-out split *worse* ([docs/EVAL.md](EVAL.md)). Synthetic and written by one person: a stress test, not a field study.
- **Teamwork Graph:** Atlassian Teams are read as the signed-in user through the curated `atlassianUserInTeams` query, so there is nothing to register or configure; a persisted Cypher query key is an optional override. Graph teams always win: the Jira-project fallback only fills people with no Atlassian Team and never overwrites one on later scans.
- **Rovo:** actions return structured receipts (`receiptId`, `link`, named quotes, `dataSource: live|sample`) and the prompt and skill forbid any claim without a receipt link; restricted items carry no text at all. Every conversation starter is tested to return linked receipts on both the sample data and the seeded demo.
- **Testing:** 220 vitest tests over realistic REST fixtures (offsets like `+0700`, ADF mentions and emoji, bots, reassigned issues, link-based blockers), an in-memory **fake Jira** that replays a seeded project through the real normaliser, concurrent-scan tests, the Forge CLI's own manifest validator offline, and a Playwright + axe-core harness that screenshots 26 states at 1440×900 and 390×844 with zero serious or critical accessibility findings. The main bundle is 93 kB gzipped, with the graph and each view loaded on demand.

## Challenges I ran into
- **A judge's site usually has one user, and Unsung never credits self-help.** So the demo project writes real issues, links and transitions, and tags each comment with a visible author marker (`[Unsung demo · Priya]`). Markers work only on `unsung-demo` issues and can never move credit to a real account. With two real users, no markers are needed (see testing step 3b).
- **Precision over recall.** "Thanks in advance", a reply that is itself a question, a status ping on a blocked issue, an unblocking comment that also answered a question (counted once), a pair of people chatting all day (capped): each became a guard with a test, and the eval set keeps them honest.
- **Fixes that only fit the data you looked at.** My first round of fixes from the scale eval took the dev split to 1.00 and moved the held-out split from 0.79 to 0.77. Phrase lists don't generalise; rules about how people decline, defer and chat do. That is why the published number comes from a split written after the fixes.
- **Jira's link direction.** `inwardIssue`/`outwardIssue` are easy to flip, so the seeder verifies the link it created from the blocked issue's point of view and corrects it.
- **Forge constraints.** 25-second resolvers (the seeder runs in bounded, resumable steps), the asUser-only Teamwork Graph (teams refresh when someone opens the app, at most every 12 hours, not from the nightly job), two scan streams running in parallel (each writes its own status so neither overwrites the other), and Forge SQL provisioning on a fresh install (reads fall back to a clearly flagged, read-only sample preview; writes say plainly that storage isn't ready).
- **Not turning recognition into surveillance.** Every design decision went through "would this feel like monitoring?": no ranking, opt-out everywhere (UI, agent, MCP), permission-aware receipts, and the balance view limited to admins by default.

## Accomplishments that I'm proud of
- Every number on screen opens a quote and a link, and so does every sentence the Rovo agent writes.
- The reveal works on a judge's empty site in about two minutes: install → **Seed demo project** → the same "closed 1 ticket… helped 3 people on 3 teams" moment, computed live from Jira.
- A published precision number from a blind held-out set, with its failure list and the round that went wrong, instead of "trust me".
- A Jira-only install never errors or contradicts itself: Confluence work is skipped, doc signals and Confluence drafts are switched off with a clear note, and they turn on by themselves when Confluence appears. If the site has Confluence but Unsung was installed on Jira only, it says exactly that and how to fix it, instead of claiming Confluence works.

## What I learned
- Deterministic rules plus good receipts beat a model guessing at "helpfulness": people trust what they can verify, and judges can test it.
- A labelled eval set finds the bugs that unit tests written by the same person miss: the first run showed that status pings were being credited as unblocking.
- Designing for the empty state first (welcome, sample data, demo seed, storage fallback) made the whole product better, not just the demo.
- Rovo agents are most useful when actions return evidence, not prose; the agent then writes in the user's voice without inventing anything.

## What's next
- More signals: triage hygiene for others (acceptance criteria, duplicates linked), Confluence inline-comment resolution, PR reviews via the Teamwork Graph when connectors exist.
- A held-out eval set from real (consented, anonymised) threads, and an Answered signal that weighs what the reply says over the asker's "thanks".
- A weekly "Unsung digest" for teams, opt-in.
- Writing help back into the Teamwork Graph so other apps and agents can use it.
- Marketplace listing, with a separate unlicensed build for installation links.

## Built with
Atlassian Forge · Custom UI · Forge SQL · Forge KVS · Forge async events (queue) · Forge product triggers · Forge scheduled triggers · Rovo agent · Rovo skill · Rovo actions · `rovo:mcp` · Teamwork Graph API · Jira Cloud REST API v3 · Confluence Cloud REST API v2 · TypeScript · React 19 · Vite · d3-force · Vitest · Playwright · axe-core

**Built with AI assistance.** Solo project. I chose the idea, the rules and the privacy line; much of the code was written with an AI assistant, and every behaviour shown was run on a live Jira site.

---

## Testing instructions for judges

**Fastest path (3 minutes):** Install → Jira settings → Apps → Unsung settings → **Seed demo project…** → wait 1 minute → Apps → Unsung.

**Requirements:** an Atlassian Cloud site with **Jira**. Confluence is optional (it adds the "Cared for docs" signal and private Confluence drafts). **Rovo enabled** for the agent and MCP parts; everything else works without Rovo. You need to be a **Jira admin** for settings, the scan and the demo seed.

### 1. Install (2 minutes)
1. Open the installation link above, pick your site and approve the scopes (Jira read/write, Confluence read/write, Teamwork Graph read, `manage:jira-project` for the optional demo project).
2. In Jira, open **Apps → Unsung**. A three-step welcome explains what Unsung finds, how it proves it, and the privacy promise. Click **Got it**.

### 2. See it instantly: sample-data mode (1 minute)
1. On the empty state click **Explore with sample data**. A yellow **Sample data** ribbon marks the mode: 9 fictional people on 4 teams (engineering, support and People Ops), two sprints of Jira and Confluence activity in raw REST format, pushed through the same detection engine. It never mixes with live data. Receipt links in this mode are labelled **Sample link** and are not clickable, because the sample site is fictional.
2. Try **Help map** (the reveal, graph, receipts; switch *This sprint / 30 days / Quarter*), **My Unsung** (pick a person, read the self-review draft), **Team balance** and **Privacy** (opt out).
3. Open any Jira issue and expand **Who helped here**. In sample mode it shows sample issue PAY-212. Click **Thank Priya**, add a note, confirm: in sample mode nothing is posted.

### 3. Watch live detection: Seed demo project (3 minutes)
1. Go to **Jira settings → Apps → Unsung settings**. If you loaded sample data, that's fine: seeding switches you to live data.
2. In **Demo project**, click **Seed demo project…**. The dialog lists exactly what will be created (7 issues, 14 comments, 2 blocker links added then resolved, 6 moves to Done, all labelled `unsung-demo`). Tick the box and click **Create demo project**.
   - If your account can't create projects, Unsung asks for an **existing project key** and adds only labelled issues there.
3. Wait about **one minute** while the queued scans run, then open **Apps → Unsung**. The reveal now reads *"Priya Raman closed 1 ticket this sprint. Priya also helped 3 people on 3 teams, and unblocked 2 of them."* Open a receipt, then **Open UNSUNG-… ↗** to see the source comments and the resolved blocker link in Jira.
4. On a seeded issue (e.g. the "Refund webhook retries" one), use **Who helped here → Thank Priya**: this time a real thank-you comment is posted as you after the preview.
5. To clean up: **Unsung settings → Demo project → Remove demo** moves the project to Jira's trash and clears its events.

### 3b. Two real users, no markers (3 minutes)
Jira Free allows 10 users, so a second account is enough.
1. As **user A**, create an issue assigned to yourself and move it to **Blocked** (or flag it).
2. As **user B**, comment on it with something that actually helps, for example "The sandbox key needs the merchant prefix; I added the helper in PR #12, reuse it for every retry." (A bare "+1" or "any update?" is deliberately not credited.)
3. As **user A**, move the issue out of Blocked (and, optionally, reply "Thanks B, that worked").
4. About a minute later, **Apps → Unsung** credits B with unblocking A, with the comment as the receipt. A's **Who helped here** panel on that issue offers **Thank B**.

### 4. Your own data
In **Unsung settings**, click **Run scan now**. Unsung reads the last 90 days of Jira (and Confluence, if present) in the background; the status line shows both streams and says *done* only when both finish. After that, comments, status changes and page edits are picked up from product events. Teams come from Atlassian Teams automatically; the **Teams** card shows how many people have one and what to do if none are found.

### 5. Rovo agent and MCP
The agent appears in **Rovo chat → Agents → Unsung** a few minutes after install. Try the starters, which work on both sample and seeded data:
- "Who are the go-to helpers here this quarter?"
- "Who's the go-to person for refund or webhook problems?"
- "Who helped with sandbox keys, and how?"

Then, on a seeded issue: "Thank everyone who helped on <issue key>" (the agent shows previews and posts only after you say yes), and if your own account has helped someone: "Draft my self-review from the help I gave this quarter". Every answer links its receipts; in sample mode the agent says the results are sample data. The **unsung-recognition** skill can be added to any other agent in Rovo Studio.

### What to expect on an unusual site
- **Jira only:** a note says Confluence isn't on the site; doc signals and Confluence drafts are off, the "Docs cared for" tile is hidden, and nothing errors.
- **Confluence on the site, but Unsung installed on Jira only** (the link above installs on Jira): Unsung settings says *"Confluence: app not installed"* and treats Confluence as off instead of failing quietly. Installing Unsung on the site's Confluence as well switches doc signals on.
- **Very little activity:** a banner shows how many moments were found and offers sample data or the demo seed.
- **Storage still provisioning right after install:** a banner explains it and shows a read-only sample preview; try again after a few minutes.
