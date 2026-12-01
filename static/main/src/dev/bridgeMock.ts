/**
 * Local dev harness: a stand-in for @forge/bridge. `invoke` goes through the SAME dispatcher as
 * the Forge resolver (src/core/dispatch.ts) into the real application service, over an in-memory
 * repo, so the UI is exercised end to end without a Forge site. Only used with `vite --mode harness`.
 *
 * URL switches:
 *   module=unsung-home|unsung-issue-panel|unsung-admin|unsung-privacy   issue=PAY-212
 *   empty=1        fresh install, no data          low=1        a few live events only
 *   storage=fail   Forge SQL down → read-only sample preview
 *   confluence=0   Jira-only site                  welcome=1    first-run welcome card
 *   confluence=403 site has Confluence, app installed on Jira only
 *   admin=0        non-admin viewer                seedcreate=0 seeder may not create projects
 *   theme=dark     tab=me|balance|privacy          latency=ms
 */
import { UnsungService, onboardedKey, type Writer } from '../../../../src/core/service';
import { MemoryRepo, StorageError } from '../../../../src/core/repo';
import { HANDLERS, dispatch, samplePreviewService, type Handler } from '../../../../src/core/dispatch';
import { allowAll, buildContext, detectAll, normalizeJiraIssue, type Person } from '../../../../src/engine';
import { FakeJira } from '../../../../test/fakeJira';
import type { JiraClient } from '../../../../src/core/demoSeed';

const params = new URLSearchParams(globalThis.location?.search ?? '');
const flag = (k: string) => params.get(k) === '1';
const repo = new MemoryRepo();
const writer: Writer = {
  async postIssueComment(issueKey) {
    return { id: 'local-1', url: `https://unsung-sample.atlassian.net/browse/${issueKey}` };
  },
  async createConfluenceDraft(_space, title) {
    return { id: 'local-2', url: `https://unsung-sample.atlassian.net/wiki/drafts/${encodeURIComponent(title)}` };
  },
};
const viewer = { accountId: '712020:harness-viewer', isAdmin: params.get('admin') !== '0' };
const products = async () =>
  params.get('confluence') === '0'
    ? { confluence: false, confluenceState: 'absent' as const }
    : params.get('confluence') === '403'
      ? { confluence: false, confluenceState: 'not-installed' as const }
      : { confluence: true, confluenceState: 'on' as const };

// A fake Jira for the "Seed demo project" flow: slowed down a little so progress is visible.
const fakeJira = new FakeJira({ canCreateProject: params.get('seedcreate') !== '0', existingProjects: ['OPS'], startAt: Date.now() - 3 * 3_600_000 });
const slowJira: JiraClient = {
  async request(method, path, body) {
    await new Promise((r) => setTimeout(r, 25));
    return fakeJira.request(method, path, body);
  },
};
/** What the Forge queue does after a seed: scan each new issue through the real normaliser + detectors. */
async function scanFake(keys: string[]): Promise<void> {
  const settings = await repo.getSettings();
  for (const key of keys) {
    const { issue, comments } = fakeJira.toJiraIssue(key);
    const n = normalizeJiraIssue(issue, { siteUrl: 'https://your-site.atlassian.net', statusCategories: { 'to do': 'new', 'in progress': 'indeterminate', done: 'done' }, comments });
    await repo.upsertPeople(n.people);
    const people: Person[] = await repo.listPeople();
    const events = detectAll([n.timeline], buildContext({ people, teams: await repo.getTeams(), optedOut: [...(await repo.getOptOuts())], config: settings.engine }));
    await repo.replaceEventsForSource('jira', n.timeline.id, events, false);
    if (n.timeline.resolvedAt && n.timeline.assigneeId) await repo.upsertTickets([{ issueKey: key, accountId: n.timeline.assigneeId, resolvedAt: n.timeline.resolvedAt }], false);
  }
}

const service = new UnsungService({ repo, checker: allowAll, viewer, writer, products, jiraAsUser: viewer.isAdmin ? slowJira : undefined, onSeeded: scanFake, seedBudgetMs: 500 });

const ready = (async () => {
  if (!flag('welcome')) await repo.setKv(onboardedKey(viewer.accountId), true);
  if (flag('empty')) return;
  await service.loadSample();
  if (flag('low')) {
    // A real site a day after install: three live events, no sample mode.
    const few = (await repo.listEvents({ sample: true })).filter((e) => e.sourceType === 'jira').slice(-3);
    await repo.clearSample();
    await repo.saveSettings({ ...(await repo.getSettings()), sampleMode: false });
    for (const e of few) await repo.replaceEventsForSource(e.sourceType, e.sourceId, [{ ...e, sample: false }], false);
  }
})();

const brokenRepo = new Proxy(new MemoryRepo(), {
  get(target, prop, recv) {
    const v = Reflect.get(target, prop, recv);
    return typeof v === 'function' ? () => Promise.reject(new StorageError('Forge SQL unavailable (harness)')) : v;
  },
});
const storageDown = params.get('storage') === 'fail';

const handlers: Record<string, Handler> = {
  ...HANDLERS,
  startScan: async (s) => {
    await s.getSettings();
    return { state: 'idle', issuesScanned: 0, pagesScanned: 0, eventsFound: 0, message: 'Scanning needs a Forge site; the harness uses sample data.' };
  },
  refreshTeams: async (s) => {
    await s.getSettings();
    const r = { at: new Date().toISOString(), source: 'teamwork-graph', teams: 3, fromGraph: 8, fromProjects: 0, graphAttempted: true };
    await repo.setKv('teams:last', r);
    return r;
  },
  refreshTeamsIfStale: async () => ({ refreshed: false }),
};

const latency = () => new Promise((r) => setTimeout(r, Number(params.get('latency') ?? 120)));

export async function invoke(name: string, payload: Record<string, unknown> = {}): Promise<unknown> {
  await ready;
  await latency();
  const r = await dispatch(name, payload, { issueKey: params.get('issue') ?? 'PAY-212' }, {
    handlers,
    service: async () => (storageDown ? new UnsungService({ repo: brokenRepo as MemoryRepo, checker: allowAll, viewer, writer, products }) : service),
    fallback: () => samplePreviewService(viewer, products),
    log: (m, e) => console.warn(m, e),
  });
  return structuredClone(r);
}

export const view = {
  async getContext() {
    return { moduleKey: params.get('module') ?? 'unsung-home', extension: { issue: { key: params.get('issue') ?? 'PAY-212' } } };
  },
  theme: {
    async enable() {
      if (params.get('theme') === 'dark') document.documentElement.setAttribute('data-color-mode', 'dark');
    },
  },
};

export const router = { open: (url: string) => globalThis.open(url, '_blank'), navigate: (url: string) => globalThis.open(url, '_blank') };
export const showFlag = () => ({ close: () => undefined });
export const requestTeamworkGraph = async () => ({ data: null });
