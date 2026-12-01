/**
 * Forge adapters for Jira, Confluence and the Teamwork Graph.
 * No external egress: every call goes through product APIs.
 */
import api, { assumeTrustedRoute, route } from '@forge/api';
import {
  normalizeConfluencePage,
  normalizeJiraIssue,
  type ConfComment,
  type ConfPage,
  type ConfVersion,
  type JiraComment,
  type JiraIssue,
  type PermissionChecker,
  type Person,
  type Timeline,
} from '../engine';
import type { Products, Writer } from '../core/service';
import { productsFromConfluenceProbe } from '../core/products';
import type { JiraClient } from '../core/demoSeed';

async function json<T>(res: { ok: boolean; status: number; json(): Promise<unknown>; text(): Promise<string> }, what: string): Promise<T> {
  if (!res.ok) throw new Error(`${what} failed: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as T;
}

let siteUrlCache: string | undefined;
export async function siteUrl(): Promise<string> {
  if (siteUrlCache) return siteUrlCache;
  const info = await json<{ baseUrl: string }>(await api.asApp().requestJira(route`/rest/api/3/serverInfo`), 'serverInfo');
  siteUrlCache = info.baseUrl;
  return info.baseUrl;
}

let statusCats: Record<string, string> | undefined;
async function statusCategories(): Promise<Record<string, string>> {
  if (statusCats) return statusCats;
  const list = await json<{ name: string; statusCategory: { key: string } }[]>(await api.asApp().requestJira(route`/rest/api/3/status`), 'statuses');
  statusCats = Object.fromEntries(list.map((s) => [s.name.toLowerCase(), s.statusCategory.key]));
  return statusCats;
}

const ISSUE_FIELDS = 'summary,created,resolutiondate,project,reporter,assignee,status,labels';

/** Fetch one issue with full changelog + all comments, then normalise it. */
export async function fetchIssueTimeline(issueKey: string): Promise<{ timeline: Timeline; people: Person[]; raw: JiraIssue }> {
  const raw = await json<JiraIssue>(await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}?expand=changelog&fields=${ISSUE_FIELDS}`), `issue ${issueKey}`);
  // The issue's embedded changelog stops at 100 entries; page the dedicated endpoint when needed.
  const histories = raw.changelog?.histories ?? [];
  if (histories.length >= 100) {
    let startAt = 100;
    for (let i = 0; i < 10; i++) {
      const page = await json<{ values: typeof histories; isLast: boolean }>(
        await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/changelog?startAt=${startAt}&maxResults=100`),
        'changelog',
      );
      histories.push(...page.values);
      if (page.isLast || page.values.length === 0) break;
      startAt += page.values.length;
    }
    raw.changelog = { histories };
  }
  const comments: JiraComment[] = [];
  for (let startAt = 0, i = 0; i < 10; i++) {
    const page = await json<{ comments: JiraComment[]; total: number }>(
      await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/comment?startAt=${startAt}&maxResults=100&orderBy=created`),
      'comments',
    );
    comments.push(...page.comments);
    startAt += page.comments.length;
    if (startAt >= page.total || page.comments.length === 0) break;
  }
  const n = normalizeJiraIssue(raw, { siteUrl: await siteUrl(), statusCategories: await statusCategories(), comments });
  return { ...n, raw };
}

/** One page of recently updated issue keys (new enhanced JQL search with token paging). */
export async function searchIssueKeys(jql: string, nextPageToken?: string): Promise<{ keys: string[]; nextPageToken?: string }> {
  const body = { jql, fields: ['key'], maxResults: 50, ...(nextPageToken ? { nextPageToken } : {}) };
  const res = await json<{ issues: { key: string }[]; nextPageToken?: string }>(
    await api.asApp().requestJira(route`/rest/api/3/search/jql`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) }),
    'search',
  );
  return { keys: res.issues.map((i) => i.key), nextPageToken: res.nextPageToken };
}

/** Recently modified Confluence pages, newest first. */
export async function listRecentPages(cursor?: string): Promise<{ pages: (ConfPage & { spaceId: string; version?: { createdAt: string } })[]; cursor?: string }> {
  const url = cursor ? route`/wiki/api/v2/pages?limit=25&sort=-modified-date&cursor=${cursor}` : route`/wiki/api/v2/pages?limit=25&sort=-modified-date`;
  const res = await json<{ results: (ConfPage & { spaceId: string; version?: { createdAt: string } })[]; _links?: { next?: string } }>(await api.asApp().requestConfluence(url), 'pages');
  const next = res._links?.next ? new URLSearchParams(res._links.next.split('?')[1]).get('cursor') ?? undefined : undefined;
  return { pages: res.results, cursor: next };
}

const spaceKeys = new Map<string, string>();
async function spaceKey(spaceId: string): Promise<string> {
  if (spaceKeys.has(spaceId)) return spaceKeys.get(spaceId)!;
  const s = await json<{ key: string }>(await api.asApp().requestConfluence(route`/wiki/api/v2/spaces/${spaceId}`), 'space');
  spaceKeys.set(spaceId, s.key);
  return s.key;
}

/** Fetch a page with the versions we need (inside the lookback, plus the one before) and its comments. */
export async function fetchPageTimeline(pageId: string, sinceIso: string, displayNames: Record<string, string>): Promise<{ timeline: Timeline; people: Person[]; spaceKey: string }> {
  const page = await json<ConfPage & { spaceId: string }>(await api.asApp().requestConfluence(route`/wiki/api/v2/pages/${pageId}`), `page ${pageId}`);
  const versionsRes = await json<{ results: ConfVersion[] }>(await api.asApp().requestConfluence(route`/wiki/api/v2/pages/${pageId}/versions?limit=50`), 'versions');
  const versions = versionsRes.results.sort((a, b) => a.number - b.number);
  const firstRecent = versions.findIndex((v) => v.createdAt >= sinceIso);
  const needed = firstRecent < 0 ? [] : versions.slice(Math.max(0, firstRecent - 1));
  const bodies: Record<number, string> = {};
  for (const v of needed) {
    const body = await json<{ body?: { storage?: { value: string } } }>(
      await api.asApp().requestConfluence(route`/wiki/api/v2/pages/${pageId}?version=${v.number}&body-format=storage`),
      `page ${pageId} v${v.number}`,
    );
    bodies[v.number] = body.body?.storage?.value ?? '';
  }
  const comments = await json<{ results: ConfComment[] }>(
    await api.asApp().requestConfluence(route`/wiki/api/v2/pages/${pageId}/footer-comments?body-format=storage&limit=100`),
    'footer comments',
  );
  const key = await spaceKey(page.spaceId);
  const n = normalizeConfluencePage({ siteUrl: await siteUrl(), spaceKey: key, page, versions: needed, bodies, comments: comments.results, displayNames });
  return { ...n, spaceKey: key };
}

export async function fetchUsers(accountIds: string[]): Promise<Person[]> {
  const out: Person[] = [];
  for (let i = 0; i < accountIds.length; i += 50) {
    const chunk = accountIds.slice(i, i + 50);
    const params = chunk.map((id) => `accountId=${encodeURIComponent(id)}`).join('&');
    const res = await api.asApp().requestJira(assumeTrustedRoute(`/rest/api/3/user/bulk?maxResults=50&${params}`));
    if (!res.ok) continue;
    const body = (await res.json()) as { values: { accountId: string; displayName: string; accountType: string; avatarUrls?: Record<string, string> }[] };
    out.push(...body.values.map((u) => ({ accountId: u.accountId, displayName: u.displayName, accountType: u.accountType, avatarUrl: u.avatarUrls?.['48x48'] })));
  }
  return out;
}

/** Viewer-permission filtering: the viewer only sees receipts from issues/pages they can open. */
export function userPermissionChecker(): PermissionChecker {
  return {
    async visibleSources(type, ids) {
      const ok = new Set<string>();
      if (type === 'jira') {
        for (let i = 0; i < ids.length; i += 100) {
          const chunk = ids.slice(i, i + 100).map(Number).filter(Number.isFinite);
          const res = await api
            .asUser()
            .requestJira(route`/rest/api/3/permissions/check`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ projectPermissions: [{ permissions: ['BROWSE_PROJECTS'], issues: chunk }] }),
            })
            .catch(() => undefined);
          if (!res?.ok) continue;
          const body = (await res.json()) as { projectPermissions?: { issues?: number[] }[] };
          for (const id of body.projectPermissions?.[0]?.issues ?? []) ok.add(String(id));
        }
      } else {
        // Jira-only site (or Confluence unreachable): nothing to open, so receipts are redacted, never an error.
        if (!(await detectProducts()).confluence) return ok;
        await Promise.all(
          ids.map(async (id) => {
            try {
              const res = await api.asUser().requestConfluence(route`/wiki/api/v2/pages/${id}`);
              if (res.ok) ok.add(id);
            } catch {
              // treat as not visible
            }
          }),
        );
      }
      return ok;
    },
  };
}

export const forgeWriter: Writer = {
  async postIssueComment(issueKey, adf) {
    const res = await json<{ id: string }>(
      await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body: adf }) }),
      'post comment',
    );
    return { id: res.id, url: `${await siteUrl()}/browse/${issueKey}?focusedCommentId=${res.id}` };
  },
  async createConfluenceDraft(key, title, storage) {
    const spaces = await json<{ results: { id: string }[] }>(await api.asUser().requestConfluence(route`/wiki/api/v2/spaces?keys=${key}`), 'space lookup');
    if (!spaces.results[0]) throw new Error(`Space ${key} not found`);
    const page = await json<{ id: string; _links?: { webui?: string; editui?: string } }>(
      await api.asUser().requestConfluence(route`/wiki/api/v2/pages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ spaceId: spaces.results[0].id, status: 'draft', title, body: { representation: 'storage', value: storage } }),
      }),
      'create draft',
    );
    return { id: page.id, url: `${await siteUrl()}/wiki${page._links?.editui ?? page._links?.webui ?? `/pages/${page.id}`}` };
  },
};

/**
 * Teamwork Graph, user → Atlassian team. The default is the curated `atlassianUserInTeams` field:
 * it needs no registration, so it works on every install with no settings. A persisted Cypher
 * query key (registered against the Unsung app in the TWG query builder) is an optional override.
 */
export const USER_IN_TEAMS_GRAPHQL = `
query unsung_userInTeams($userId: ID!) {
  atlassianUserInTeams(userId: $userId, first: 25) {
    edges { node { __typename ... on AtlassianTeam { id displayName } } }
  }
}`;

/** Optional override: a persisted Cypher query (raw Cypher is unavailable to new apps). */
export const USER_TEAMS_GRAPHQL = `
query unsung_userTeams($queryKey: String!, $queryParams: CypherRequestParams) {
  customQuery(queryKey: $queryKey, queryParams: $queryParams, first: 25) {
    edges { node { columns { key value {
      __typename
      ... on CypherQueryResultListNode { nodes { id data { __typename ... on AtlassianTeam { id displayName } } } }
    } } } }
  }
}`;

export const USER_TEAMS_CYPHER = 'MATCH (u:AtlassianUser {ari: $id})-[:atlassian_user_is_in_atlassian_team]->(t:AtlassianTeam) RETURN collect(distinct t) as teams';

type GraphBody = {
  errors?: { message?: string }[];
  data?: {
    atlassianUserInTeams?: { edges?: { node?: { displayName?: string } }[] };
    customQuery?: { edges?: { node?: { columns?: { key: string; value?: { nodes?: { data?: { displayName?: string } }[] } }[] } }[] };
  };
};

/** Team names in a Teamwork Graph response (curated or persisted shape), sorted for a stable pick. */
export function teamNamesFromGraph(body: GraphBody): string[] {
  const curated = (body.data?.atlassianUserInTeams?.edges ?? []).map((e) => e.node?.displayName);
  const persisted = (body.data?.customQuery?.edges ?? [])
    .flatMap((e) => e.node?.columns ?? [])
    .filter((c) => c.key === 'teams')
    .flatMap((c) => c.value?.nodes ?? [])
    .map((n) => n.data?.displayName);
  return [...new Set([...curated, ...persisted].filter((x): x is string => !!x && !!x.trim()))].sort();
}

/** Teamwork Graph requests run as the signed-in user (asUser), so call this from a resolver. */
export async function fetchTeamsFromGraph(accountIds: string[], queryKey = ''): Promise<{ teams: Record<string, string>; error?: string }> {
  const teams: Record<string, string> = {};
  let error: string | undefined;
  // Resolvers have 25 s: look people up 8 at a time, and at most 200 per refresh.
  const one = async (id: string): Promise<void> => {
    const ari = `ari:cloud:identity::user/${id}`;
    try {
      const res = queryKey
        ? await api.asUser().requestTeamworkGraph(USER_TEAMS_GRAPHQL, { queryKey, queryParams: { id: ari } })
        : await api.asUser().requestTeamworkGraph(USER_IN_TEAMS_GRAPHQL, { userId: ari });
      const body = (await res.json()) as GraphBody;
      if (body.errors?.length) error ??= String(body.errors[0].message ?? 'Teamwork Graph error').slice(0, 200);
      else if (!res.ok) error ??= `Teamwork Graph answered HTTP ${res.status}`;
      const names = teamNamesFromGraph(body);
      if (names[0]) teams[id] = names[0];
    } catch (e) {
      // Graph unavailable for this user: the Jira-project fallback covers them.
      error ??= String((e as Error).message ?? e).slice(0, 200);
    }
  };
  const ids = accountIds.slice(0, 200);
  for (let i = 0; i < ids.length; i += 8) await Promise.all(ids.slice(i, i + 8).map(one));
  return { teams, ...(error ? { error } : {}) };
}

let productsCache: { at: number; value: Products } | undefined;
/**
 * Is Confluence on this site and reachable by the app? Jira-only installs answer 404 (or throw);
 * 401/403 still means Confluence exists. Cached per warm instance for 10 minutes.
 */
export async function detectProducts(): Promise<Products> {
  if (productsCache && Date.now() - productsCache.at < 10 * 60_000) return productsCache.value;
  let value: Products;
  try {
    const res = await api.asApp().requestConfluence(route`/wiki/api/v2/spaces?limit=1`);
    value = productsFromConfluenceProbe(res.status);
  } catch {
    value = productsFromConfluenceProbe('error');
  }
  productsCache = { at: Date.now(), value };
  return productsCache.value;
}

/** Jira REST as the signed-in user, for the admin-only demo seeder. Paths are built by the seeder with encoded parts. */
export function userJiraClient(): JiraClient {
  return {
    async request(method, path, body) {
      const res = await api.asUser().requestJira(assumeTrustedRoute(path), {
        method,
        headers: { Accept: 'application/json', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
      const text = res.status === 204 ? '' : await res.text();
      let data: unknown;
      try {
        data = text ? JSON.parse(text) : undefined;
      } catch {
        data = undefined;
      }
      return { ok: res.ok, status: res.status, data: data as never, text: res.ok ? undefined : text };
    },
  };
}
