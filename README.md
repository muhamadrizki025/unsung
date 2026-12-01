# Unsung: credit for the work nobody sees

> *Priya closed 3 tickets this sprint. She also helped 7 people on 3 teams, and unblocked 5 of them.*

Unsung is a Forge app for **Jira and Confluence** that finds the help that never becomes a ticket:
unblocking a teammate, answering someone else's question, improving a page you don't own, helping a
new joiner, helping another team. Every item comes with a **receipt**: the quoted comment, status change
or page edit it came from, plus a link. People can thank each other in one click, managers can see who
carries the team, and anyone can draft a self-review from evidence in seconds.

**Who it's for:** People/HR partners and line managers in review season (see invisible load before
burnout and calibration, as shares and never a ranking), employees who need evidence for their
self-review, and everyone who wants to say thanks where the help happened.

**Codegeist 2026 · Apps for Business Teams** · bonus fit: Best Agents (Rovo agent + reusable `rovo:skill` +
5 reusable actions), Atlassian MCP (`rovo:mcp` + [`mcp/skill.md`](mcp/skill.md)), Teamwork Graph (Atlassian Teams).

- Runs on Atlassian: **no external egress**, **no Forge LLM**. Detection is deterministic and tested.
- Celebrate, don't surveil: no rankings, no "least helpful", opt-out, viewer-permission-aware receipts.
- **Measured:** on a blind held-out set of 400 synthetic threads (written after every fix, run once),
  precision **0.84**, recall **0.86**, and **38 false credits on 184 noise-only threads**
  (Unblocked 0.93 / 0.89 · Answered 0.70 / 0.77 · Cared for docs 1.00 / 1.00). Answered is the weak
  signal: polite "ok, thanks" after a non-answer still fools it, and every such credit carries its
  quote and a one-click **Not help?**. Seeded generator, three splits with disjoint wording, a 63-case
  hand set as a regression test, and the before/after of each fix: `npm run eval`, [docs/EVAL.md](docs/EVAL.md).

![Help map](docs/screenshots/home-desktop.png)

---

## For judges: install and try it (5 minutes)

**Installation link:** https://developer.atlassian.com/console/install/e8cb65e3-a25f-4a8e-b05f-3eedf771aa3b?signature=AYABeKDrqfCOs5gtpRN3LXWCOiwAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBg589TSu8pn8tyLS12FpWxwAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDGw2hlADpzq5SlK4YAIBEIA7StYzG%2Bn1xgH7Ue5gP%2BPT21HFBCYqBnkprjR7rw5PFmPndCLAx%2B%2BwK7V0%2FQAaootkvLEL6WpJ0ZCa8OcAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEsUXlcm0bKW4%2BIOcnf%2FkhOAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMWKElfOdgw8h4vQuEAgEQgDsp%2BSsiNqwYsukZkrFWiZ3tMzv57SBCrYm8HBQcBkvebEkJKrtWRn0jET4ujElfJNNaUMedg1af5N%2FXBAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAVhmmqf851DcE5LPfp2UjiQAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxwU%2BFwNZLkmZ46g7sCARCAOxAdVUJM71IOHJJWylucj9W4OvKDuQ3AcoE3GSjYoT0FxpOW07qss3KVwhcK7jwC0JtNg7qxpWushXhhAgAAAAAMAAAQAAAAAAAAAAAAAAAAAClPoKirJ0ZBybgk34Pu4xj%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADI1XH2e6Zwjolyo0UF0NysIOUyFfB8Y3a4LTSCzWJXGE%2BJpOcZgEWCHezO7ZYoB%2Bl4zZc34NMfPq8pRWP1Q%2FDirEL4%3D&product=jira

**Fastest path (3 minutes):** Install → Jira settings → Apps → Unsung settings → **Seed demo project…** → wait 1 minute → Apps → Unsung.

Requirements: an Atlassian Cloud site with **Jira** (Confluence recommended). **Rovo enabled** for the
agent and MCP parts. Everything else works without Rovo.

1. Open the installation link, choose your site, and approve the scopes (Jira, Confluence, Teamwork Graph read,
   and `manage:jira-project`, used only by the optional demo project).
2. In Jira, open **Apps → Unsung**. A three-step welcome explains what Unsung finds, the receipts, and the privacy promise.
3. **See it instantly:** click **Explore with sample data**. A clearly labelled dataset (9 fictional people,
   4 teams incl. Support and People Ops, ~2 sprints of Jira issues and Confluence pages) is pushed **through the same detection engine**
   as live data and kept separate from it.
4. Explore:
   - **Help map**: the "tickets vs help" reveal, the animated who-helps-whom graph, and per-person receipts.
     Switch *This sprint / 30 days / Quarter*.
   - **My Unsung**: pick a sample person, read their receipts and their **self-review draft**.
   - **Team balance** (admins): help share vs ticket share per person, with concentration alerts.
   - **Privacy**: opt out, and the principles Unsung follows.
5. Open any Jira issue and expand **Who helped here** (in sample mode it shows sample issue PAY-212).
   Click **Thank Priya**, add a note, and confirm. In sample mode nothing is posted; with live data a
   kudos comment is posted as you.
6. **Watch live detection, even as the only user:** **Jira settings → Apps → Unsung settings → Demo project →
   Seed demo project…**. After an explicit confirmation Unsung creates, as you, a project "Unsung demo" (or uses an
   existing project you pick) with 7 issues, 14 comments, 2 blocker links (added, then resolved) and 6 transitions,
   all labelled `unsung-demo`. About a minute later the help map shows *"Priya Raman closed 1 ticket this sprint.
   Priya also helped 3 people on 3 teams, and unblocked 2 of them."*, computed by the live pipeline. **Remove demo**
   undoes it. (Comments carry a marker like `[Unsung demo · Priya]`; only on `unsung-demo` issues are they attributed
   to five fictional people, because Unsung never credits self-help. See `src/engine/demo.ts`.)
7. **Your own data:** in Unsung settings click **Switch to live data**, then **Run scan now**. Unsung reads the last
   90 days in the background (comments, changelog, links, Confluence versions) and stays fresh from Jira/Confluence events.
8. Rovo: open Rovo chat, pick the **Unsung** agent and try the starters: *"Who are the go-to helpers here this
   quarter?"*, *"Who's the go-to person for refund or webhook problems?"*, *"Who helped with sandbox keys, and how?"*.
   They return linked receipts on both sample data and the seeded demo. The reusable **unsung-recognition** skill
   ([`skills/unsung-recognition/SKILL.md`](skills/unsung-recognition/SKILL.md)) can be added to any agent.
9. **Two real users, no markers:** user B comments something that actually helps on user A's blocked issue;
   A moves it out of Blocked; a minute later B is credited. (A bare "+1" or "any update?" is not credited.)

**Unusual sites are handled:** Jira-only installs skip Confluence work and say so (doc signals and Confluence drafts
switch on when Confluence appears); sites with little activity get a banner offering sample data or the demo seed;
if Forge SQL is still provisioning right after install, reads show a clearly flagged read-only sample preview and
writes explain that storage isn't ready yet.

### Optional configuration (Unsung settings)

| Setting | Default | Why |
|---|---|---|
| "Blocked" statuses | blocked, on hold, waiting, impeded, waiting for support | Your workflow's names. Flagged and "is blocked by" links always count. |
| Unblock window | 48 h | How soon after a helper's comment the issue must leave Blocked. |
| Doc edit size | 25 words | Smaller edits (typos) are ignored. |
| Minimum confidence | 0.5 | Precision over recall. |
| Team balance view | Jira admins only | Or everyone, or off. |
| Teamwork Graph query key | empty | Optional. Empty uses Atlassian Teams directly (no setup). |
| Thank-you footer | off | Adds "Credited with Unsung…" to posted comments. Off: the comment ends with the user's words. |
| Space for self-review drafts | empty | Drafts are created as **private drafts** in this space. |
| Excluded projects / spaces | empty | e.g. HR, LEGAL: never read. |

**Teamwork Graph teams (no setup).** Unsung reads each person's Atlassian Teams with the curated
`atlassianUserInTeams` query, as whoever opens the app (the graph is asUser-only), at most every 12 hours,
plus on **Refresh teams** in settings. Graph teams always win: the fallback ("the Jira project you're helped in
most") only fills people with no Atlassian Team and never overwrites one on later scans or nightly runs. The
**Teams** card in settings shows how many people came from each source, the last graph error if any, and the
steps to create teams when none exist.

*Optional override:* if team membership lives in a custom relationship, register a persisted query in the
[TWG query builder](https://teamwork-graph.atlassian.com/query-builder) against the Unsung app (a contributor
on the app does this once; the key then works on every install), paste the key and click **Refresh teams**:

```cypher
MATCH (u:AtlassianUser {ari: $id})-[:atlassian_user_is_in_atlassian_team]->(t:AtlassianTeam)
RETURN collect(distinct t) as teams
```

---

## What it detects (deterministic, every item explains itself)

| Signal | Rule | Source |
|---|---|---|
| **Unblocked** | Someone other than the assignee/reporter comments while an issue is blocked (Blocked-like status, Flagged, or "is blocked by" link) and it unblocks within the window. Without the owner's thanks the comment must carry help itself (substantive, not a question such as "any update?"). Secondary helpers count only if the owner acknowledges them. | Jira comments + changelog |
| **Answered** | A question (lexicon + `?`) gets a reply from someone else (threaded, @mention, or next speaker); the asker's acknowledgement ("thanks", "that worked", 🙏, "makasih"…) raises confidence. "Thanks in advance" and counter-questions don't count. | Jira + Confluence comments |
| **Cared for docs** | A non-owner, non-creator edit session (versions merged within 60 min) that changes ≥ N words, or a "fix/outdated/update" edit of ≥ N/2 words. | Confluence page versions |
| **New joiner helped** | Any of the above where the helped person's first activity is < 90 days old. | Derived |
| **Cross-team** | Helper and helped are on different Atlassian Teams (Jira project as the fallback). | Teamwork Graph |

Guards: bots and automation ignored, no self-help, opt-out, excluded people/projects, dedupe (an
unblocking comment that also answered a question counts once), per-pair-per-day cap, "Not help?"
feedback that survives rescans.

---

## Develop

```bash
npm install && npm --prefix static/main install
npm test                       # vitest: engine, sample data, service, dispatcher, Rovo actions, demo seeder, teams, scans, eval floors (220 tests)
npm run eval                   # precision/recall per signal: 63 hand cases + 3 × 400 seeded synthetic threads (eval/)
npm run typecheck              # backend + UI
npm run build:ui               # static/main/dist (what Forge serves)
node scripts/validate-manifest.cjs   # same validator forge lint/deploy uses, offline
```

**Local harness (no Forge site needed):** the UI runs against the real application service over an
in-memory repo seeded with the sample dataset (`@forge/bridge` is aliased to `static/main/src/dev/bridgeMock.ts`).

```bash
npm --prefix static/main run dev          # http://127.0.0.1:5173/?module=unsung-home
# other modules: ?module=unsung-issue-panel&issue=PAY-212 · ?module=unsung-admin · ?module=unsung-privacy
# options: &theme=dark · &tab=me|balance|privacy · &empty=1 · &low=1 · &welcome=1 · &storage=fail
#          &confluence=0 · &admin=0 · &seedcreate=0  (the demo seeder runs against an in-memory fake Jira)
npm --prefix static/main run build:harness && node scripts/screenshot.mjs   # Playwright + axe-core → docs/screenshots, docs/a11y-report.json
```

**Deploy (needs a logged-in Forge CLI):**

```bash
forge register unsung            # once: writes the real app id into manifest.yml
npm run build:ui
forge deploy -e development
forge install --site <your-site>.atlassian.net --product jira
forge install --site <your-site>.atlassian.net --product confluence   # optional, for page signals
# after a scope change (e.g. manage:jira-project), upgrade existing installs:
forge install --upgrade --site <your-site>.atlassian.net --product jira
```

Judge-facing write-ups: [docs/DEVPOST.md](docs/DEVPOST.md) (project story + testing instructions) and
[docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md) (≤3 min captions-only video).

See [ARCHITECTURE.md](ARCHITECTURE.md) for the design.

## Licence

MIT
