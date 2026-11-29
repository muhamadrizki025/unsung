/**
 * "Seed demo project": creates a small, clearly labelled Jira project on the current site so a
 * judge can watch live detection end to end, ending in the same reveal as the video ("Priya closed 1
 * ticket. She also helped 3 people on 3 teams"), (Jira REST → trigger/queue → normaliser → detectors)
 * even on a site with a single user. See src/engine/demo.ts for how the demo cast is attributed.
 *
 * Pure orchestration over a JiraClient port (the Forge adapter calls requestJira asUser as the
 * admin). The plan is a fixed list of idempotent steps; `runSeed` executes from a cursor until a
 * time budget is spent and returns the new state, so each resolver call stays well under the
 * Forge resolver timeout and a failed step can be retried without duplicating work.
 */
import { adfDoc } from '../engine/normalize/adf';
import { DEMO_LABEL, DEMO_OWNER_LABEL_PREFIX, demoMarker } from '../engine/demo';

export interface JiraResponse<T = unknown> {
  ok: boolean;
  status: number;
  data?: T;
  text?: string;
}
export interface JiraClient {
  request<T = unknown>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<JiraResponse<T>>;
}

export class SeedError extends Error {
  constructor(
    message: string,
    public code: 'needs-project' | 'jira' | 'not-allowed' = 'jira',
  ) {
    super(message);
  }
}

export const DEMO_PROJECT_NAME = 'Unsung demo';
export const DEMO_SUMMARY_PREFIX = '[Unsung demo] ';
const DEMO_KEYS = ['UNSUNG', 'UNSD', 'UNSDEMO', 'USDEMO'];
const TEMPLATES: [string, string][] = [
  ['software', 'com.pyxis.greenhopper.jira:gh-simplified-kanban-classic'],
  ['business', 'com.atlassian.jira-core-project-templates:jira-core-simplified-task-tracking'],
  ['software', 'com.pyxis.greenhopper.jira:gh-simplified-agility-kanban'],
];

export type SeedStep =
  | { op: 'project' }
  | { op: 'issueType' }
  | { op: 'issue'; ref: string; owner: string; summary: string }
  | { op: 'link'; blocker: string; blocked: string }
  | { op: 'comment'; ref: string; as: string; text: string }
  | { op: 'unlink'; blocked: string }
  | { op: 'done'; ref: string };

export interface SeedState {
  status: 'idle' | 'running' | 'done' | 'error';
  cursor: number;
  total: number;
  projectKey?: string;
  createdProject?: boolean;
  issueTypeId?: string;
  refs: Record<string, string>;
  linkIds: Record<string, string>;
  startedAt?: string;
  finishedAt?: string;
  message?: string;
  errorCode?: string;
  warnings: string[];
}

/** The story the seed tells. Every issue/comment maps to a detector the judge can then see fire. */
export const SEED_PLAN: SeedStep[] = [
  { op: 'project' },
  { op: 'issueType' },
  { op: 'issue', ref: 'BLK1', owner: 'jonas', summary: 'Staging webhook secret was rotated without notice' },
  { op: 'issue', ref: 'A1', owner: 'tomas', summary: 'Refund webhook retries fail in staging' },
  { op: 'issue', ref: 'Q1', owner: 'mei', summary: 'Customer needs a bilingual (ID/EN) invoice' },
  { op: 'issue', ref: 'BLK2', owner: 'mei', summary: 'Request new partner sandbox keys' },
  { op: 'issue', ref: 'A2', owner: 'ana', summary: 'Partner settlement sync failing in sandbox' },
  { op: 'issue', ref: 'Q2', owner: 'tomas', summary: 'Set up local environment for the ledger service' },
  { op: 'issue', ref: 'N1', owner: 'priya', summary: 'Quarterly dashboard copy review' },
  // S1 Unblocked (same team): Priya unblocks Tomás, a new joiner.
  { op: 'link', blocker: 'BLK1', blocked: 'A1' },
  { op: 'comment', ref: 'A1', as: 'tomas', text: 'Blocked: retries return 401 since the staging secret was rotated. Does anyone know where the new webhook secret lives?' },
  { op: 'comment', ref: 'A1', as: 'priya', text: 'The rotated secret is under payments/staging/webhooks in the vault. I re-synced it into the retry worker and restarted it, so give it another run now.' },
  { op: 'unlink', blocked: 'A1' },
  { op: 'done', ref: 'BLK1' },
  { op: 'comment', ref: 'A1', as: 'tomas', text: 'That worked, thanks Priya! Retries are green in staging.' },
  { op: 'done', ref: 'A1' },
  // S2 Answered (cross-team): Priya answers Mei (Customer Care), who thanks her in Indonesian.
  { op: 'comment', ref: 'Q1', as: 'mei', text: 'A customer in Jakarta needs the invoice in Indonesian and English. Do we have a bilingual template, and where is it?' },
  { op: 'comment', ref: 'Q1', as: 'priya', text: 'Yes. Use the ID/EN variant in the billing templates (invoice-bilingual) and set the locale to id-ID; the totals format themselves.' },
  { op: 'comment', ref: 'Q1', as: 'mei', text: 'Perfect, makasih Priya! Sent it to the customer.' },
  { op: 'done', ref: 'Q1' },
  // S1 Unblocked (cross-team): Priya (Payments) unblocks Ana (Platform).
  { op: 'link', blocker: 'BLK2', blocked: 'A2' },
  { op: 'comment', ref: 'A2', as: 'ana', text: 'Settlement sync is stuck: the partner sandbox rejects our keys. Blocked until we get new ones.' },
  { op: 'comment', ref: 'A2', as: 'priya', text: "I know the partner's integration lead, so I asked her directly. The new sandbox keys are in the shared vault item 'Partner sandbox 2026', and I updated the sandbox config too." },
  { op: 'unlink', blocked: 'A2' },
  { op: 'done', ref: 'BLK2' },
  { op: 'comment', ref: 'A2', as: 'ana', text: 'Unblocked, thanks Priya. The sync ran clean.' },
  // S2 + S4 + S5: Jonas (Platform) answers new joiner Tomás (Payments).
  { op: 'comment', ref: 'Q2', as: 'tomas', text: 'How do I run the ledger tests locally? They fail with a missing LEDGER_DB_URL. Is there a setup step I missed?' },
  { op: 'comment', ref: 'Q2', as: 'jonas', text: 'Run make env-dev first; it writes LEDGER_DB_URL to .env.local and starts the test database. Then run npm test -w ledger.' },
  { op: 'comment', ref: 'Q2', as: 'tomas', text: 'Thanks Jonas, that fixed it 🙏' },
  { op: 'done', ref: 'Q2' },
  // Planted noise that must NOT be credited: "thanks in advance", talking to yourself.
  { op: 'comment', ref: 'N1', as: 'priya', text: 'Could someone review the dashboard copy before Friday? Thanks in advance!' },
  { op: 'comment', ref: 'N1', as: 'priya', text: 'Added the screenshots for context.' },
  { op: 'done', ref: 'N1' },
];

/** What the confirm dialog lists, derived from the plan so the two never drift. */
export function describeSeed(plan: SeedStep[] = SEED_PLAN): { issues: number; comments: number; links: number; transitions: number; label: string } {
  const n = (op: SeedStep['op']) => plan.filter((s) => s.op === op).length;
  return { issues: n('issue'), comments: n('comment'), links: n('link'), transitions: n('done'), label: DEMO_LABEL };
}

export function newSeedState(plan: SeedStep[] = SEED_PLAN): SeedState {
  return { status: 'idle', cursor: 0, total: plan.length, refs: {}, linkIds: {}, warnings: [] };
}

const DESCRIPTION = adfDoc([
  'Created by the Unsung app’s “Seed demo project” action. Fictional people and events, labelled unsung-demo; safe to delete.',
  'Comments start with a marker such as [Unsung demo · Priya] so a single-user test site can show help between people.',
]);

const enc = encodeURIComponent;
const fail = (what: string, r: JiraResponse): never => {
  throw new SeedError(`${what} failed (HTTP ${r.status})${r.text ? `: ${r.text.slice(0, 160)}` : ''}`);
};

type LinkRow = { id: string; type?: { name?: string }; inwardIssue?: { key: string }; outwardIssue?: { key: string } };

async function findBlockLink(c: JiraClient, blocked: string, blocker: string): Promise<{ id: string; direction: 'ok' | 'reversed' } | undefined> {
  const r = await c.request<{ fields?: { issuelinks?: LinkRow[] } }>('GET', `/rest/api/3/issue/${enc(blocked)}?fields=issuelinks`);
  if (!r.ok) fail(`Reading links on ${blocked}`, r);
  for (const l of r.data?.fields?.issuelinks ?? []) {
    if (l.type?.name?.toLowerCase() !== 'blocks') continue;
    // On the blocked issue, "is blocked by X" shows X as inwardIssue.
    if (l.inwardIssue?.key === blocker) return { id: l.id, direction: 'ok' };
    if (l.outwardIssue?.key === blocker) return { id: l.id, direction: 'reversed' };
  }
  return undefined;
}

async function createLink(c: JiraClient, inward: string, outward: string): Promise<void> {
  const r = await c.request('POST', '/rest/api/3/issueLink', { type: { name: 'Blocks' }, inwardIssue: { key: inward }, outwardIssue: { key: outward } });
  if (!r.ok) fail('Linking issues', r);
}

export interface SeedOptions {
  /** Use this existing project instead of creating one. */
  projectKey?: string;
  /** Stop starting new steps after this many ms (resolver budget). */
  budgetMs?: number;
  clock?: () => number;
  nowIso?: () => string;
}

async function runStep(c: JiraClient, s: SeedStep, st: SeedState, opts: SeedOptions): Promise<void> {
  const key = (ref: string) => {
    const k = st.refs[ref];
    if (!k) throw new SeedError(`Seed step needs issue ${ref}, which was not created.`);
    return k;
  };
  switch (s.op) {
    case 'project': {
      if (st.projectKey) return;
      if (opts.projectKey) {
        const k = opts.projectKey.trim().toUpperCase();
        const r = await c.request('GET', `/rest/api/3/project/${enc(k)}`);
        if (!r.ok) throw new SeedError(`Project ${k} was not found or you can’t open it.`, 'needs-project');
        st.projectKey = k;
        st.createdProject = false;
        return;
      }
      const me = await c.request<{ accountId: string }>('GET', '/rest/api/3/myself');
      if (!me.ok || !me.data?.accountId) fail('Reading your account', me);
      let lastStatus = 0;
      for (const k of DEMO_KEYS) {
        const exists = await c.request('GET', `/rest/api/3/project/${enc(k)}`);
        if (exists.ok) continue; // key taken (maybe by an earlier seed): never write into it uninvited
        for (const [type, template] of TEMPLATES) {
          const r = await c.request<{ key: string }>('POST', '/rest/api/3/project', {
            key: k,
            name: k === DEMO_KEYS[0] ? DEMO_PROJECT_NAME : `${DEMO_PROJECT_NAME} (${k})`,
            projectTypeKey: type,
            projectTemplateKey: template,
            leadAccountId: me.data!.accountId,
            assigneeType: 'UNASSIGNED',
            description: 'Fictional demo data created by the Unsung app. Safe to delete.',
          });
          if (r.ok) {
            st.projectKey = r.data?.key ?? k;
            st.createdProject = true;
            return;
          }
          lastStatus = r.status;
          if (r.status === 401 || r.status === 403) {
            throw new SeedError('Unsung couldn’t create a project here (it needs the Administer Jira permission). Pick an existing project to seed instead.', 'needs-project');
          }
        }
        break; // templates all refused this key for a non-permission reason: don't spray more keys
      }
      throw new SeedError(`Unsung couldn’t create a demo project (HTTP ${lastStatus || 'n/a'}). Pick an existing project to seed instead.`, 'needs-project');
    }
    case 'issueType': {
      if (st.issueTypeId) return;
      const r = await c.request<{ issueTypes?: { id: string; name: string; subtask?: boolean }[]; values?: { id: string; name: string; subtask?: boolean }[] }>(
        'GET',
        `/rest/api/3/issue/createmeta/${enc(st.projectKey!)}/issuetypes`,
      );
      if (!r.ok) fail('Reading issue types', r);
      const types = (r.data?.issueTypes ?? r.data?.values ?? []).filter((t) => !t.subtask && !/epic/i.test(t.name));
      const pick = types.find((t) => /^task$/i.test(t.name)) ?? types.find((t) => /story|bug/i.test(t.name)) ?? types[0];
      if (!pick) throw new SeedError(`Project ${st.projectKey} has no issue type Unsung can use.`);
      st.issueTypeId = pick.id;
      return;
    }
    case 'issue': {
      if (st.refs[s.ref]) return;
      const r = await c.request<{ key: string }>('POST', '/rest/api/3/issue', {
        fields: {
          project: { key: st.projectKey },
          issuetype: { id: st.issueTypeId },
          summary: `${DEMO_SUMMARY_PREFIX}${s.summary}`,
          labels: [DEMO_LABEL, `${DEMO_OWNER_LABEL_PREFIX}${s.owner}`],
          description: DESCRIPTION,
        },
      });
      if (!r.ok || !r.data?.key) fail(`Creating “${s.summary}”`, r);
      st.refs[s.ref] = r.data!.key;
      return;
    }
    case 'link': {
      if (st.linkIds[s.blocked]) return;
      const blocked = key(s.blocked);
      const blocker = key(s.blocker);
      let found = await findBlockLink(c, blocked, blocker);
      if (!found) {
        await createLink(c, blocked, blocker);
        found = await findBlockLink(c, blocked, blocker);
      }
      if (found?.direction === 'reversed') {
        // Jira's inward/outward naming is famously easy to flip: verify and correct.
        await c.request('DELETE', `/rest/api/3/issueLink/${enc(found.id)}`);
        await createLink(c, blocker, blocked);
        found = await findBlockLink(c, blocked, blocker);
      }
      if (!found || found.direction !== 'ok') throw new SeedError(`Couldn’t mark ${blocked} as blocked by ${blocker}. Is the “Blocks” link type enabled?`);
      st.linkIds[s.blocked] = found.id;
      return;
    }
    case 'comment': {
      const r = await c.request('POST', `/rest/api/3/issue/${enc(key(s.ref))}/comment`, { body: adfDoc([`${demoMarker(s.as)} ${s.text}`]) });
      if (!r.ok) fail(`Commenting on ${key(s.ref)}`, r);
      return;
    }
    case 'unlink': {
      const id = st.linkIds[s.blocked];
      if (!id) return;
      const r = await c.request('DELETE', `/rest/api/3/issueLink/${enc(id)}`);
      if (!r.ok && r.status !== 404) fail('Removing the blocker link', r);
      delete st.linkIds[s.blocked];
      return;
    }
    case 'done': {
      const k = key(s.ref);
      const r = await c.request<{ transitions: { id: string; name: string; to?: { statusCategory?: { key?: string } } }[] }>('GET', `/rest/api/3/issue/${enc(k)}/transitions`);
      if (!r.ok) fail(`Reading transitions for ${k}`, r);
      const t = r.data?.transitions.find((x) => x.to?.statusCategory?.key === 'done');
      if (!t) {
        st.warnings.push(`${k}: no transition to a Done status, left open.`);
        return;
      }
      const p = await c.request('POST', `/rest/api/3/issue/${enc(k)}/transitions`, { transition: { id: t.id } });
      if (!p.ok) st.warnings.push(`${k}: couldn’t move to Done (HTTP ${p.status}).`);
      return;
    }
  }
}

/**
 * Run seed steps from `state.cursor` until the plan ends or the time budget is spent.
 * Comments are not idempotent, so the cursor advances only after a step succeeds and a failed
 * step is reported (state.status = 'error') instead of being retried blindly.
 */
export async function runSeed(c: JiraClient, state: SeedState, opts: SeedOptions = {}, plan: SeedStep[] = SEED_PLAN): Promise<SeedState> {
  const st: SeedState = structuredClone(state);
  const clock = opts.clock ?? Date.now;
  const now = opts.nowIso ?? (() => new Date().toISOString());
  const start = clock();
  const budget = opts.budgetMs ?? 8000;
  st.total = plan.length;
  if (st.status === 'done') return st;
  st.status = 'running';
  st.startedAt ??= now();
  st.message = undefined;
  st.errorCode = undefined;
  while (st.cursor < plan.length) {
    if (clock() - start > budget) return st;
    try {
      await runStep(c, plan[st.cursor], st, opts);
    } catch (e) {
      st.status = 'error';
      st.message = e instanceof Error ? e.message : String(e);
      st.errorCode = e instanceof SeedError ? e.code : 'jira';
      return st;
    }
    st.cursor++;
  }
  st.status = 'done';
  st.finishedAt = now();
  return st;
}

/** Undo a seed: delete the project Unsung created (to Jira's trash) or only the labelled issues. */
export async function removeSeed(c: JiraClient, st: SeedState): Promise<{ removed: 'project' | 'issues' | 'nothing'; failed: string[] }> {
  const failed: string[] = [];
  if (st.createdProject && st.projectKey) {
    const r = await c.request('DELETE', `/rest/api/3/project/${enc(st.projectKey)}?enableUndo=true`);
    if (r.ok || r.status === 404) return { removed: 'project', failed };
    failed.push(st.projectKey);
  }
  const keys = Object.values(st.refs);
  for (const k of keys) {
    const r = await c.request('DELETE', `/rest/api/3/issue/${enc(k)}`);
    if (!r.ok && r.status !== 404) failed.push(k);
  }
  return { removed: keys.length ? 'issues' : 'nothing', failed };
}
