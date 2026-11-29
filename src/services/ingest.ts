/**
 * Ingestion: backfill through the async queue (resumable, paged), live updates from product
 * event triggers, and the nightly team refresh. Every path ends in the same pure engine.
 */
import { Queue } from '@forge/events';
import { buildContext, detectAll, isDemoId, type Person, type Timeline } from '../engine';
import type { Repo } from '../core/repo';
import { detectProducts, fetchIssueTimeline, fetchPageTimeline, fetchTeamsFromGraph, fetchUsers, listRecentPages, searchIssueKeys } from './atlassian';

export const queue = new Queue({ key: 'unsung-scan' });

export type ScanJob =
  | { kind: 'jira-page'; nextPageToken?: string }
  | { kind: 'conf-page'; cursor?: string }
  | { kind: 'jira-issue'; key: string }
  | { kind: 'conf-one'; pageId: string }
  | { kind: 'teams' };

export async function startBackfill(repo: Repo): Promise<void> {
  const prev = await repo.getScanStatus();
  if (prev.state === 'running' && prev.startedAt && Date.now() - Date.parse(prev.startedAt) < 30 * 60_000) return;
  const { confluence } = await detectProducts();
  await repo.setScanStatus({
    state: 'running',
    startedAt: new Date().toISOString(),
    issuesScanned: 0,
    pagesScanned: 0,
    eventsFound: 0,
    message: confluence ? undefined : 'Confluence isn’t on this site: scanning Jira only.',
  });
  // Jira-only install: never enqueue Confluence work that can only fail.
  await queue.push(confluence ? [{ body: { kind: 'jira-page' } }, { body: { kind: 'conf-page' } }] : [{ body: { kind: 'jira-page' } }]);
}

async function rescan(repo: Repo, t: Timeline, people: Person[]): Promise<number> {
  const settings = await repo.getSettings();
  await repo.upsertPeople(people);
  const [known, teams, optedOut] = await Promise.all([repo.listPeople(), repo.getTeams(), repo.getOptOuts()]);
  const ctx = buildContext({ people: [...known, ...people], teams, optedOut, config: settings.engine });
  const events = detectAll([t], ctx);
  await repo.replaceEventsForSource(t.source, t.id, events, false);
  return events.length;
}

export async function scanIssue(repo: Repo, key: string): Promise<number> {
  const { timeline, people } = await fetchIssueTimeline(key);
  // timeline.assigneeId (not the raw field) so seeded demo issues credit their fictional owner.
  if (timeline.source === 'jira' && timeline.resolvedAt && timeline.assigneeId) {
    await repo.upsertTickets([{ issueKey: key, accountId: timeline.assigneeId, resolvedAt: timeline.resolvedAt! }], false);
  }
  return rescan(repo, timeline, people);
}

export async function scanPage(repo: Repo, pageId: string): Promise<number> {
  const settings = await repo.getSettings();
  const since = new Date(Date.now() - settings.lookbackDays * 86_400_000).toISOString();
  const names = Object.fromEntries((await repo.listPeople()).map((p) => [p.accountId, p.displayName]));
  const { timeline, people, spaceKey } = await fetchPageTimeline(pageId, since, names);
  if (settings.scanSpaces.length && !settings.scanSpaces.includes(spaceKey)) return 0;
  return rescan(repo, timeline, people);
}

/** Fill in display names for people only seen in Confluence, then assign teams (Teamwork Graph first). */
export async function refreshPeopleAndTeams(repo: Repo, opts: { useGraph: boolean }): Promise<{ source: 'teamwork-graph' | 'projects'; teams: number }> {
  const people = await repo.listPeople();
  const unnamed = people.filter((p) => !p.displayName || p.displayName === 'Unknown').map((p) => p.accountId);
  if (unnamed.length) await repo.upsertPeople(await fetchUsers(unnamed));
  const settings = await repo.getSettings();
  const humans = (await repo.listPeople()).filter((p) => p.accountType !== 'app').map((p) => p.accountId);
  let teams: Record<string, string> = {};
  let source: 'teamwork-graph' | 'projects' = 'teamwork-graph';
  if (opts.useGraph && settings.twgTeamsQueryKey) teams = await fetchTeamsFromGraph(humans, settings.twgTeamsQueryKey);
  if (Object.keys(teams).length === 0) {
    source = 'projects';
    // Fallback when the graph has no teams: the project where someone helps most is their "team".
    const events = await repo.listEvents({ sample: false });
    const counts = new Map<string, Map<string, number>>();
    // Seeded demo people keep their fictional teams.
    for (const e of events.filter((x) => x.sourceType === 'jira' && !isDemoId(x.helpedId))) {
      const m = counts.get(e.helpedId) ?? new Map<string, number>();
      m.set(e.container, (m.get(e.container) ?? 0) + 1);
      counts.set(e.helpedId, m);
    }
    for (const [id, m] of counts) teams[id] = `${[...m.entries()].sort((a, b) => b[1] - a[1])[0][0]} project`;
  }
  await repo.setTeams(teams);
  return { source, teams: new Set(Object.values(teams)).size };
}

export async function handleJob(repo: Repo, job: ScanJob): Promise<void> {
  const settings = await repo.getSettings();
  const status = await repo.getScanStatus();
  switch (job.kind) {
    case 'jira-page': {
      const projects = settings.scanProjects.length ? ` AND project in (${settings.scanProjects.map((p) => `"${p.replace(/"/g, '')}"`).join(',')})` : '';
      const { keys, nextPageToken } = await searchIssueKeys(`updated >= -${settings.lookbackDays}d${projects} ORDER BY updated DESC`, job.nextPageToken);
      let found = 0;
      for (const key of keys) found += await scanIssue(repo, key).catch(() => 0);
      status.issuesScanned += keys.length;
      status.eventsFound += found;
      if (nextPageToken && status.issuesScanned < 2000) await queue.push({ body: { kind: 'jira-page', nextPageToken } });
      else await queue.push({ body: { kind: 'teams' } });
      break;
    }
    case 'conf-page': {
      if (!(await detectProducts()).confluence) break;
      const since = new Date(Date.now() - settings.lookbackDays * 86_400_000).toISOString();
      let listed: Awaited<ReturnType<typeof listRecentPages>>;
      try {
        listed = await listRecentPages(job.cursor);
      } catch (e) {
        // A Confluence problem must never fail the Jira scan: note it and move on.
        status.message = `Confluence pages skipped: ${String((e as Error).message ?? e).slice(0, 120)}`;
        break;
      }
      const { pages, cursor } = listed;
      let found = 0;
      const recent = pages.filter((p) => (p.version?.createdAt ?? since) >= since);
      for (const p of recent) found += await scanPage(repo, p.id).catch(() => 0);
      status.pagesScanned += recent.length;
      status.eventsFound += found;
      if (cursor && recent.length === pages.length && status.pagesScanned < 1000) await queue.push({ body: { kind: 'conf-page', cursor } });
      break;
    }
    case 'jira-issue':
      await scanIssue(repo, job.key);
      return;
    case 'conf-one':
      if ((await detectProducts()).confluence) await scanPage(repo, job.pageId);
      return;
    case 'teams':
      // Background jobs have no user, and the Teamwork Graph is asUser-only: the graph refresh
      // runs from the admin's "Refresh teams" resolver; here we only keep names + fallback fresh.
      if (!Object.keys(await repo.getTeams()).length) await refreshPeopleAndTeams(repo, { useGraph: false });
      else await refreshPeopleAndTeams(repo, { useGraph: false }).catch(() => undefined);
      status.state = 'done';
      status.finishedAt = new Date().toISOString();
      break;
  }
  await repo.setScanStatus(status);
}
