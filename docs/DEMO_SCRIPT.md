# Unsung: demo video script (2:50, captions only)

**Format.** 1080p screen recording of Jira Cloud with Unsung installed (record at 2560×1440, export 1080p).
No voice-over, no music (or a royalty-free track at low volume). Captions are large white text on a dark
band at the bottom, max two lines, on screen for the whole beat. Cursor highlight on, 1.25× zoom on clicks.
No third-party logos besides Atlassian's own UI. English only.

**Before recording** (see "Reset" at the bottom): a site with Unsung installed and Rovo enabled; the demo
project seeded about two minutes earlier so the scan has finished; the sample dataset available for the
richer map. Two browser profiles are not needed: the whole story works with one admin account.

| # | Time | Screen (what happens) | On-screen caption |
|---|---|---|---|
| 1 | 0:00–0:06 | Jira board of the seeded **Unsung demo** project, Done column: Priya's one ticket ("[Unsung demo] Quarterly dashboard copy review", label `unsung-demo-owner-priya`). Slow push-in. | **Priya closed 1 ticket this sprint.** |
| 2 | 0:06–0:14 | Click **Apps → Unsung**. The reveal animates: "Priya also helped 3 people on 3 teams, and unblocked 2 of them." The tally bar for help grows past the ticket bar. | **She also helped 3 people on 3 teams. No report shows that.** |
| 3 | 0:14–0:20 | Title card over the blurred map: logo + "Unsung". | **Unsung: credit for the work nobody sees.** |
| 4 | 0:20–0:34 | Click **See Priya's receipts**. Scroll the receipt: ASKED (Ana's comment), HELPED (Priya's comment), THANKED, then the facts "Was blocked by UNSUNG-4 · blocker unlinked 1 min after Priya's comment". | **Every item is a receipt: the quote, the status change, the link.** |
| 5 | 0:34–0:44 | Click **Open UNSUNG-5 ↗**: the real Jira issue with the comments and the resolved "is blocked by" link in its history. | **Found in ordinary Jira activity. Rule-based, no AI guesses.** |
| 6 | 0:44–1:02 | Back in Unsung settings → **Demo project** card. Click **Seed demo project…**: the confirm dialog lists 7 issues, 14 comments, 2 blocker links, the `unsung-demo` label. Tick the box, **Create demo project**, progress bar fills. Cut (jump) to the help map filling in. | **No team handy? Seed a labelled demo project and watch live detection, end to end.** |
| 7 | 1:02–1:12 | The People list: Tomás has the green "new joiner" tag on his receipt; the graph shows the cross-team arc from Priya to Ana. | **Cross-team help and help for new joiners are called out.** |
| 8 | 1:12–1:30 | Open Jira issue **UNSUNG-2**. Expand **Who helped here** → **Thank Priya** → add a note → preview → **Post thank-you**. The kudos comment appears in the issue. | **Thank people where the help happened. You see the comment before it posts.** |
| 9 | 1:30–1:50 | **My Unsung** (sample data, viewing as Priya, Quarter): the self-review draft with themed sections and a link on every line. Click **Copy markdown** / **Save as private Confluence draft**. | **Review season: a self-review drafted from evidence in seconds. Private until you share it.** |
| 10 | 1:50–2:05 | **Team balance** (sample data, This sprint): the alert "Priya carries 100% of Payments' unblocking while owning 19% of its closed tickets", help share vs ticket share bars. | **Managers see who carries the team, before burnout and before reviews.** |
| 11 | 2:05–2:30 | Rovo chat, agent **Unsung**. Click the starter "Who's the go-to person for refund or webhook problems?" The answer lists receipts with **open** links. Then "Thank everyone who helped on UNSUNG-2": the agent shows the preview and asks before posting. | **Ask Rovo. The Unsung agent only cites real receipts, and asks before it writes.** |
| 12 | 2:30–2:38 | A third-party AI client calling the `get-help-given` MCP tool, results with links. | **Also available as MCP tools for any AI client.** |
| 13 | 2:38–2:50 | **Privacy** tab: opt-out switch and the principles. End card: logo, "Runs on Atlassian · No external calls · No Forge LLM". | **Celebrate, don't surveil. Unsung.** |

**Total: 2:50.** If time is tight, cut beat 12 (MCP) first, then beat 10.

## Caption style
- White (#FFFFFF) text, 44 px semibold at 1080p, on a 70% black band, bottom-centred, 80 px safe margin.
- Bold the numbers in beats 1–2 in the spotlight amber (#FFC451).
- Each caption appears 0.2 s after the beat starts and leaves 0.2 s before it ends.

## Reset before each take
1. In **Unsung settings → Demo project**, click **Remove demo** (moves project UNSUNG to Jira's trash and clears its events), then empty it from trash if you want key UNSUNG again.
2. Click **Seed demo project…** and wait about two minutes for the queued scans.
3. For the richer map and Team balance (beats 9–10), click **Load sample data**; click **Switch to live data** to go back.
4. Close any old Rovo chats so the agent starts fresh.

## Shots to capture as stills (for Devpost)
`docs/screenshots/seeded-live-desktop.png`, `home-desktop.png`, `issue-thank-dialog.png`, `me-desktop.png`,
`balance-desktop.png`, `seed-confirm-dialog.png`, `welcome-desktop.png`, `privacy-desktop.png`.
