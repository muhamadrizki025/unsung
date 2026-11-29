# Unsung: credit for the work nobody sees

> *Priya closed 3 tickets this sprint. She also helped 7 people on 3 teams, and unblocked 5 of them.*

Unsung is a Forge app for **Jira and Confluence** that finds the help that never becomes a ticket:
unblocking a teammate, answering someone else's question, improving a page you don't own, helping a
new joiner, helping another team. Every item comes with a **receipt**: the quoted comment, status change
or page edit it came from, plus a link. People can thank each other in one click, managers can see who
carries the team, and anyone can draft a self-review from evidence in seconds.

**Codegeist 2026 · Apps for Business Teams** · bonus fit: Best Agents (Rovo agent + 5 reusable actions),
Atlassian MCP (`rovo:mcp` + [`mcp/skill.md`](mcp/skill.md)), Teamwork Graph (user → team).

- Runs on Atlassian: **no external egress**, **no Forge LLM**. Detection is deterministic and tested.
- Celebrate, don't surveil: no rankings, no "least helpful", opt-out, viewer-permission-aware receipts.

![Help map](docs/screenshots/home-desktop.png)

---

## For judges: install and try it (5 minutes)

**Installation link:** `https://developer.atlassian.com/console/install/<PLACEHOLDER-filled-in-at-submission>`

Requirements: an Atlassian Cloud site with **Jira** (Confluence recommended). **Rovo enabled** for the
agent and MCP parts. Everything else works without Rovo.

1. Open the installation link, choose your site, and approve the scopes (Jira, Confluence, Teamwork Graph read,
   and `manage:jira-project`, used only by the optional demo project).
2. In Jira, open **Apps → Unsung**. A three-step welcome explains what Unsung finds, the receipts, and the privacy promise.
3. **See it instantly:** click **Explore with sample data**. A clearly labelled dataset (8 fictional people,
   3 teams, ~2 sprints of Jira issues and Confluence pages) is pushed **through the same detection engine**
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
8. Rovo: open Rovo chat, pick the **Unsung** agent and try *"Who helped me most this month, and how?"* or
   *"Draft my self-review from the help I gave this quarter"*. Every answer links its receipts.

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
| Teamwork Graph query key | empty | Saved user→team Cypher query (see below). Without it, teams fall back to Jira projects. |
| Space for self-review drafts | empty | Drafts are created as **private drafts** in this space. |
| Excluded projects / spaces | empty | e.g. HR, LEGAL: never read. |

**Teamwork Graph teams.** New apps can't send raw Cypher, so register this query once in the
[TWG query builder](https://teamwork-graph.atlassian.com/query-builder) against the Unsung app, then paste
the returned `queryKey` into settings and click **Refresh teams**:

```cypher
MATCH (u:AtlassianUser {ari: $id})-[:atlassian_user_is_in_atlassian_team]->(t:AtlassianTeam)
RETURN collect(distinct t) as teams
```

---

## What it detects (deterministic, every item explains itself)

| Signal | Rule | Source |
|---|---|---|
| **Unblocked** | Someone other than the assignee/reporter comments while an issue is blocked (Blocked-like status, Flagged, or "is blocked by" link) and it unblocks within the window. Secondary helpers count only if the owner acknowledges them. | Jira comments + changelog |
| **Answered** | A question (lexicon + `?`) gets a reply from someone else (threaded, @mention, or next speaker); the asker's acknowledgement ("thanks", "that worked", 🙏, "makasih"…) raises confidence. "Thanks in advance" and counter-questions don't count. | Jira + Confluence comments |
| **Cared for docs** | A non-owner, non-creator edit session (versions merged within 60 min) that changes ≥ N words, or a "fix/outdated/update" edit of ≥ N/2 words. | Confluence page versions |
| **New joiner helped** | Any of the above where the helped person's first activity is < 90 days old. | Derived |
| **Cross-team** | Helper and helped are on different Atlassian Teams. | Teamwork Graph |

Guards: bots and automation ignored, no self-help, opt-out, excluded people/projects, dedupe (an
unblocking comment that also answered a question counts once), per-pair-per-day cap, "Not help?"
feedback that survives rescans.

---

## Develop

```bash
npm install && npm --prefix static/main install
npm test                       # vitest: engine, sample data, service, dispatcher, Rovo actions, demo seeder (148 tests)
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
