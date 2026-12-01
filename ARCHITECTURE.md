# Unsung architecture

```
 Jira / Confluence REST ──► normalize/ ──► Timelines ──► signals/ ──► detect (guards) ──► HelpEvents + receipts
        ▲  (asApp, paged)     (ADF, storage,                (S1 unblock, S2 answer,         │
        │                      UTC times)                    S3 doc care, S4/S5 tags)       ▼
  ingest.ts ◄── async queue ◄── triggers / admin "Run scan"                       Repo (Forge SQL + KVS)
                                                                                         │
 Custom UI (React) ──invoke──► resolver ──► UnsungService ──► privacy (opt-out, not-help, viewer perms)
 Rovo agent / MCP tools ─────► action fns ─┘        │          aggregate (overview, graph, spotlight, balance)
                                                    └────────► compose (self-review draft, thank-you ADF)
```

## Layers

| Layer | Path | Forge imports? | Notes |
|---|---|---|---|
| Engine | `src/engine/` | **none** | Pure TypeScript. Normalisers, detectors, guards, aggregates, privacy, writers. Fully unit-tested over realistic REST fixtures. |
| Sample data | `src/sample/` | none | Raw Jira REST v3 / Confluence REST v2 shaped payloads for 9 personas on 4 teams (Payments, Platform, Customer Care, People Ops), ~2 sprints, including planted noise. Run through the real engine. |
| Application | `src/core/` | none | `UnsungService` (every use case), `Repo` port + `MemoryRepo`, settings sanitiser, `dispatch.ts` (the one resolver table + error mapping + storage fallback, shared by Forge and the harness), `actions.ts` (Rovo/MCP result shaping), `demoSeed.ts` (demo project seeder over a `JiraClient` port). Runs in Forge, in vitest and in the browser harness. |
| Forge adapters | `src/services/` | yes | `ForgeRepo` (Forge SQL tables + KVS), Jira/Confluence/TWG clients, viewer permission checker, writer (comment, Confluence draft), ingestion jobs. |
| Entry points | `src/index.ts` | yes | UI resolver, queue consumer, product triggers, nightly scheduled trigger, five Rovo action handlers. |
| UI | `static/main/` | `@forge/bridge` | One Custom UI bundle for four modules (global page, issue panel, admin page, personal settings), switched on `moduleKey`. |

## Data model (Forge SQL, MySQL dialect)

- `help_event(id PK, kind, helper_id, helped_id, source_type, source_id, source_key, container, occurred_at, confidence, status, sample, payload JSON)`; indexes on helper, helped, source, key, time. `payload` keeps the full event with its receipt.
- `person(account_id PK, display_name, account_type, first_seen_at, avatar_url, team, opted_out)`
- `ticket_close(issue_key, sample, account_id, resolved_at)`: the "tickets" side of tickets vs help.
- `thanks(id, source_key, helper_id, thanker_id, created_at, comment_url)`
- KVS: `settings:v1`; scan state split per stream (`scan:run`, `scan:jira`, `scan:conf`) so the parallel Jira and Confluence jobs never overwrite each other, combined by `combineScan` ("done" only when every stream is); `app:teams:last` for the last team refresh.

Sample rows carry `sample = 1` and never mix with live rows; "Switch to live data" deletes them.

## Ingestion

- **Backfill**: admin clicks *Run scan* → two queue jobs (`jira-page`, `conf-page`). Each job handles one page
  (50 issues via `POST /rest/api/3/search/jql` token paging; 25 Confluence pages via v2 cursor), scans every
  item, then enqueues the next page. Resumable, bounded (2,000 issues / 1,000 pages per scan), 900 s consumer timeout.
- **Per issue**: issue with `expand=changelog` (+ `/changelog` paging past 100), all comments (paged), status
  categories → `normalizeJiraIssue` → `detectAll` → `replaceEventsForSource` (keeps "not help" feedback).
- **Per page**: versions inside the lookback plus the one before, their storage bodies, footer comments → `normalizeConfluencePage`.
- **Live**: `avi:jira:commented:issue`, `avi:jira:updated:issue`, `avi:confluence:updated:page`,
  `avi:confluence:created:comment` → enqueue a single-source rescan (30 s delay to coalesce bursts).
- **Teams**: Teamwork Graph curated `atlassianUserInTeams` (no registration; a persisted `customQuery` key is an optional
  override), run **asUser** (the TWG API is asUser-only) on any UI visit when the last graph read is older than 12 h
  (`refreshTeamsIfStale`) and from the admin's *Refresh teams*. `person.team_source` records `graph | projects | demo | sample`;
  the fallback (the project where a person is helped most) only writes rows whose source is empty or `projects`, so the
  nightly job and every scan keep graph teams.

## Robustness on a judge's site

- **Jira-only.** `detectProducts()` probes `GET /wiki/api/v2/spaces?limit=1` asApp and reads the status with
  `productsFromConfluenceProbe()` (`src/core/products.ts`): 2xx = `on`; 401/403 = `not-installed` (the site has Confluence but
  the app was installed on Jira only, so it cannot read pages; treated as off and the UI/admin say how to install it there);
  anything else = `absent`. Cached 10 min. Without Confluence the backfill never enqueues Confluence jobs, Confluence triggers are no-ops, the permission
  checker treats pages as not visible (redacted, never an error), and saving a self-review explains "copy the markdown instead".
  A Confluence failure during a scan is recorded in the scan message and never fails the Jira scan. `compatibility.confluence.required: false`.
- **Storage.** `ForgeRepo` wraps every SQL/KVS call; a failed migration or query throws `StorageError` and the migration retries
  on the next call. `dispatch()` serves the read-only resolvers (`READ_ONLY`) from an in-memory sample preview
  (`samplePreviewService`) flagged `storage: 'degraded'`; writes return a plain "storage isn't ready" message. Rovo actions never fall back.
- **Empty / thin data.** `bootstrap` returns `hasData`, `liveEvents`, `lowData` (< 5 live events), `canLoadSample`, `canSeed`,
  `onboarded` (per-user KVS flag for the first-run welcome) and `products`; the UI picks the empty, low-data or welcome state from these.
- Unknown errors are logged server-side and reach the user as a generic message (no stack traces or internals).

## Demo seed (admin action)

`seedDemo({ confirm: true, projectKey? })` → `runSeed()` executes a fixed plan (`SEED_PLAN`: project → issue type → 7 issues →
blocker links → 14 comments → unlinks → transitions) through `requestJira` **asUser** (the admin), at most ~8 s per resolver call,
resuming from a cursor stored in KVS. It creates project `UNSUNG` (next free key; never writes into an existing project unless the
admin names one), verifies and corrects the "is blocked by" link direction, and on completion sets the demo cast's fictional teams,
leaves sample mode and enqueues `jira-issue` scans for the new keys. `removeDemo` trashes the created project (or deletes only the
labelled issues) and `deleteDemoData()` clears demo events/people/tickets.

Attribution (`src/engine/demo.ts`): on issues labelled `unsung-demo`, comments starting `[Unsung demo · <Name>]` are attributed to
`unsung-demo:<slug>` for the five names in `DEMO_CAST` only, and the owner comes from the `unsung-demo-owner-<slug>` label. Markers
are inert on unlabelled issues and can never produce a real account id. `test/demoSeed.test.ts` replays the seeded project from an
in-memory fake Jira through the real normaliser and detectors and asserts exactly the planted help (and the reveal) is found.

## Privacy and permissions

- Reads for ingestion run `asApp`; **what a viewer sees is filtered per viewer**: `POST /rest/api/3/permissions/check`
  (BROWSE_PROJECTS on issue ids) and `GET /wiki/api/v2/pages/{id}` asUser. Events on sources the viewer can't open
  stay counted but lose every quote, title and link (`redact`).
- Opt-out (`person.opted_out`) removes a person as helper and as helped from every view, the agent and MCP.
- "Not help?" can be set by the helper, the helped person or an admin.
- Posting a thank-you and saving a self-review run `asUser` and only after explicit confirmation (UI dialog; Rovo
  actions require `confirm=true`, which the agent prompt only sends after a yes).
- No external egress (`permissions.external` absent), no Forge LLM. Rovo does the prose; actions return only real events.

## Rovo and MCP

- Actions return receipts (`receiptId`, `link`, named `evidence`, `facts`), `dataSource: live|sample`, a citation rule and an explicit
  `message` when nothing is found; restricted items carry no title, quote or link. `test/agent-contract.test.ts` checks the manifest,
  prompt and handlers stay in sync.
- `rovo:agent` **Unsung** with prompt `prompts/agent.md` and five actions: `get-help-given`, `get-help-received`,
  `find-go-to-helpers` (GET), `draft-thank-you`, `draft-self-review` (CREATE, two-step confirm).
- `rovo:mcp` **Unsung** exposes the three read actions as MCP tools; `mcp/skill.md` is the open skill file.

## Testing

- `test/*.test.ts` (vitest): text heuristics (multilingual thanks, false thanks, questions), ADF/storage flattening,
  timezone normalisation, assignee replay, each detector incl. edge cases, guards, aggregates, privacy redaction,
  self-review/thank-you writers, sample-dataset invariants (noise never credited), and the service over `MemoryRepo`.
- Fixtures in `test/fixtures/` mirror real REST payloads (offsets like `+0700`, ADF mentions/emoji/code blocks,
  bot comments, link-based blockers, reassigned issues, Confluence version histories).
- `scripts/validate-manifest.cjs` runs the Forge CLI's own manifest validator offline (or a standalone `@forge/manifest`
  via `FORGE_MANIFEST_MODULE`).
- `eval/` (`npm run eval`): 63 hand cases plus a seeded synthetic generator (`eval/synth.ts`, 3 × 400 threads, disjoint
  wording per split, a cast of its own). See `docs/EVAL.md` for the protocol and why only held-out B is quoted.
- `scripts/screenshot.mjs` drives the harness build with Playwright at 1440×900 and 390×844 (26 states, including welcome,
  low data, storage fallback, Jira-only and the seed flow), runs axe-core on each, writes `docs/a11y-report.json`, and fails on
  page errors, horizontal overflow or serious/critical accessibility violations.
- UI performance: each module and the d3-force graph are lazy chunks; the issue panel never downloads the graph or settings.
