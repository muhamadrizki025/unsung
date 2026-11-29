/**
 * Forge entry points. Handlers named in manifest.yml → `index.<export>`.
 */
import Resolver from '@forge/resolver';
import api, { route } from '@forge/api';
import { UnsungService, UserError, type Viewer } from './core/service';
import { HANDLERS, dispatch, samplePreviewService, type CallContext, type Handler } from './core/dispatch';
import * as actions from './core/actions';
import { ForgeRepo } from './services/forgeRepo';
import { detectProducts, forgeWriter, userJiraClient, userPermissionChecker } from './services/atlassian';
import { handleJob, queue, refreshPeopleAndTeams, startBackfill, type ScanJob } from './services/ingest';

const repo = new ForgeRepo();
const log = (m: string, e: unknown) => console.error(m, e);

async function isJiraAdmin(): Promise<boolean> {
  try {
    const res = await api.asUser().requestJira(route`/rest/api/3/mypermissions?permissions=ADMINISTER`);
    if (!res.ok) return false;
    const body = (await res.json()) as { permissions?: { ADMINISTER?: { havePermission?: boolean } } };
    return !!body.permissions?.ADMINISTER?.havePermission;
  } catch {
    return false;
  }
}

async function viewerFor(accountId: string | undefined): Promise<Viewer> {
  if (!accountId) throw new UserError('Unsung needs a signed-in user.', 'forbidden');
  return { accountId, isAdmin: await isJiraAdmin() };
}

async function serviceFor(accountId: string | undefined, opts: { ui?: boolean } = {}): Promise<UnsungService> {
  const viewer = await viewerFor(accountId);
  return new UnsungService({
    repo,
    checker: userPermissionChecker(),
    viewer,
    writer: forgeWriter,
    products: detectProducts,
    // The seeder acts as the admin who pressed the button, from the UI only (never from Rovo).
    jiraAsUser: opts.ui && viewer.isAdmin ? userJiraClient() : undefined,
    onSeeded: async (keys) => {
      if (keys.length) await queue.push(keys.map((key, i) => ({ body: { kind: 'jira-issue', key } as ScanJob, delayInSeconds: 5 + i })));
    },
  });
}

// ───────────── UI resolver ─────────────
type Req = { payload: Record<string, unknown>; context: { accountId?: string; extension?: { issue?: { key?: string } } } };

/** Forge-only handlers (they need the queue or the Teamwork Graph); everything else lives in core/dispatch. */
const FORGE_HANDLERS: Record<string, Handler> = {
  ...HANDLERS,
  startScan: async (s) => {
    await s.getSettings(); // admin only
    await startBackfill(repo);
    return repo.getScanStatus();
  },
  refreshTeams: async (s) => {
    await s.getSettings(); // admin only
    return refreshPeopleAndTeams(repo, { useGraph: true });
  },
};

const resolver = new Resolver();
for (const name of Object.keys(FORGE_HANDLERS)) {
  resolver.define(name, async (req) => {
    const r = req as unknown as Req;
    const ctx: CallContext = { issueKey: r.context.extension?.issue?.key };
    return dispatch(name, r.payload ?? {}, ctx, {
      handlers: FORGE_HANDLERS,
      service: () => serviceFor(r.context.accountId, { ui: true }),
      fallback: async () => samplePreviewService(await viewerFor(r.context.accountId), detectProducts),
      log,
    });
  });
}

export const handler = resolver.getDefinitions();

// ───────────── async queue consumer ─────────────
const worker = new Resolver();
worker.define('run', async (req) => {
  const job = (req as unknown as { payload: ScanJob }).payload;
  try {
    await handleJob(repo, job);
  } catch (e) {
    console.error('scan job failed', job.kind, e);
    const st = await repo.getScanStatus();
    await repo.setScanStatus({ ...st, state: 'error', message: String((e as Error).message ?? e).slice(0, 300) });
  }
});
export const scanWorker = worker.getDefinitions();

// ───────────── product event triggers (live updates) ─────────────
export async function onJiraEvent(event: { issue?: { key?: string } }): Promise<void> {
  const key = event.issue?.key;
  if (key) await queue.push({ body: { kind: 'jira-issue', key }, delayInSeconds: 30 });
}

export async function onConfluenceEvent(event: { content?: { id?: string; type?: string; container?: { id?: string } }; page?: { id?: string } }): Promise<void> {
  const c = event.content;
  const pageId = c?.type === 'page' ? c.id : c?.container?.id ?? event.page?.id;
  if (pageId) await queue.push({ body: { kind: 'conf-one', pageId: String(pageId) }, delayInSeconds: 30 });
}

// ───────────── scheduled trigger ─────────────
export async function nightly(): Promise<void> {
  await queue.push({ body: { kind: 'teams' } });
}

// ───────────── Rovo actions + MCP tools ─────────────
// Shaping lives in core/actions.ts (tested). No storage fallback here: the agent only sees real data.
type ActionCtx = { principal?: { accountId?: string } };
const run = <T>(p: actions.ActionPayload, c: ActionCtx | undefined, fn: (s: UnsungService) => Promise<T>) =>
  actions.runAction(() => serviceFor(c?.principal?.accountId ?? p.context?.accountId), fn, log);

export const actionHelpGiven = (p: actions.ActionPayload, c?: ActionCtx) => run(p, c, (s) => actions.helpGiven(s, p));
export const actionHelpReceived = (p: actions.ActionPayload, c?: ActionCtx) => run(p, c, (s) => actions.helpReceived(s, p));
export const actionGoToHelpers = (p: actions.ActionPayload, c?: ActionCtx) => run(p, c, (s) => actions.goToHelpers(s, p));
export const actionDraftThanks = (p: actions.ActionPayload, c?: ActionCtx) => run(p, c, (s) => actions.draftThanks(s, p));
export const actionSelfReview = (p: actions.ActionPayload, c?: ActionCtx) => run(p, c, (s) => actions.selfReview(s, p));
