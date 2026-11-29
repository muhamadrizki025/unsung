import type { FieldChange, IssueTimeline, Person, TextItem } from '../types';
import { adfToText } from './adf';
import { toIso } from '../text';
import { demoId, demoOwnerFromLabels, demoPerson, isDemoIssue, parseDemoMarker } from '../demo';

/** Minimal shapes of the Jira Cloud REST v3 payloads we read. */
export interface JiraUser {
  accountId: string;
  displayName?: string;
  accountType?: string;
  avatarUrls?: Record<string, string>;
}
export interface JiraComment {
  id: string;
  author?: JiraUser;
  body: unknown;
  created: string;
}
export interface JiraChangeItem {
  field: string;
  fieldtype?: string;
  fieldId?: string;
  from?: string | null;
  fromString?: string | null;
  to?: string | null;
  toString?: string | null;
}
export interface JiraHistory {
  id: string;
  author?: JiraUser;
  created: string;
  items: JiraChangeItem[];
}
export interface JiraIssue {
  id: string;
  key: string;
  fields: {
    summary: string;
    created: string;
    resolutiondate?: string | null;
    project: { key: string };
    reporter?: JiraUser | null;
    assignee?: JiraUser | null;
    status?: { name: string; statusCategory?: { key: string } };
    labels?: string[];
    comment?: { comments: JiraComment[] };
  };
  changelog?: { histories: JiraHistory[] };
}

export interface NormalizeJiraOptions {
  siteUrl: string;
  /** Status name (lower-case) → status category key, from GET /rest/api/3/status. */
  statusCategories?: Record<string, string>;
  /** Extra comments fetched separately (paginated endpoint). */
  comments?: JiraComment[];
}

export function normalizeJiraIssue(issue: JiraIssue, opts: NormalizeJiraOptions): { timeline: IssueTimeline; people: Person[] } {
  const people = new Map<string, Person>();
  const remember = (u?: JiraUser | null, at?: string): void => {
    if (!u?.accountId) return;
    const prev = people.get(u.accountId);
    const firstSeen = at && (!prev?.firstSeenAt || at < prev.firstSeenAt) ? at : prev?.firstSeenAt;
    people.set(u.accountId, {
      accountId: u.accountId,
      displayName: u.displayName ?? prev?.displayName ?? 'Unknown',
      accountType: u.accountType ?? prev?.accountType,
      avatarUrl: u.avatarUrls?.['48x48'] ?? prev?.avatarUrl,
      firstSeenAt: firstSeen,
    });
  };

  const f = issue.fields;
  const base = opts.siteUrl.replace(/\/$/, '');
  const url = `${base}/browse/${issue.key}`;
  remember(f.reporter, toIso(f.created));
  remember(f.assignee);

  // Seeded demo issues (label `unsung-demo`) attribute marked comments to the fictional demo cast.
  const demo = isDemoIssue(f.labels);
  const demoOwner = demo ? demoOwnerFromLabels(f.labels) : undefined;
  if (demoOwner) people.set(demoId(demoOwner.slug), demoPerson(demoOwner, toIso(f.created)));

  const rawComments = opts.comments ?? f.comment?.comments ?? [];
  const comments: TextItem[] = rawComments
    .filter((c) => c.author?.accountId)
    .map((c) => {
      const parsed = adfToText(c.body);
      const marked = demo ? parseDemoMarker(parsed.text) : undefined;
      let authorId = c.author!.accountId;
      let text = parsed.text;
      if (marked) {
        authorId = demoId(marked.actor.slug);
        text = marked.text;
        if (!people.has(authorId)) people.set(authorId, demoPerson(marked.actor, toIso(f.created)));
      } else {
        remember(c.author, toIso(c.created));
      }
      const mentions = parsed.mentions;
      return {
        id: c.id,
        authorId,
        createdAt: toIso(c.created),
        text,
        mentions,
        url: `${url}?focusedCommentId=${c.id}`,
      };
    })
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const cats = opts.statusCategories ?? {};
  const changes: FieldChange[] = [];
  for (const h of issue.changelog?.histories ?? []) {
    remember(h.author, toIso(h.created));
    for (const it of h.items) {
      const field = (it.field ?? '').toLowerCase();
      // People fields carry account ids in from/to; everything else is readable in *String.
      const byId = field === 'assignee' || field === 'reporter';
      const to = byId ? it.to ?? null : it.toString ?? it.to ?? null;
      const from = byId ? it.from ?? null : it.fromString ?? it.from ?? null;
      changes.push({
        at: toIso(h.created),
        authorId: h.author?.accountId ?? 'unknown',
        field,
        from,
        to,
        toCategory: field === 'status' && to ? cats[to.toLowerCase()] : undefined,
      });
    }
  }
  changes.sort((a, b) => a.at.localeCompare(b.at));

  return {
    timeline: {
      source: 'jira',
      id: issue.id,
      key: issue.key,
      summary: f.summary,
      projectKey: f.project.key,
      url,
      createdAt: toIso(f.created),
      reporterId: demoOwner ? demoId(demoOwner.slug) : f.reporter?.accountId,
      assigneeId: demoOwner ? demoId(demoOwner.slug) : f.assignee?.accountId,
      // Workflows without a resolution field (common in team-managed projects): fall back to the
      // last move into a Done-category status, if the issue is still done.
      resolvedAt: f.resolutiondate
        ? toIso(f.resolutiondate)
        : f.status?.statusCategory?.key === 'done'
          ? changes.filter((c) => c.field === 'status' && c.toCategory === 'done').at(-1)?.at
          : undefined,
      statusCategory: f.status?.statusCategory?.key,
      comments,
      changes,
    },
    people: [...people.values()],
  };
}

/** Who owned the issue at a moment in time — replays assignee changes backwards from the current value. */
export function assigneeAt(t: IssueTimeline, at: string): string | undefined {
  const assigneeChanges = t.changes.filter((c) => c.field === 'assignee');
  if (assigneeChanges.length === 0) return t.assigneeId;
  let current = t.assigneeId;
  for (let i = assigneeChanges.length - 1; i >= 0; i--) {
    const c = assigneeChanges[i];
    if (c.at <= at) break;
    current = c.from ?? undefined;
  }
  return current;
}
