/**
 * A small in-memory Jira Cloud that answers the REST calls the demo seeder makes and records a
 * realistic changelog, so a seeded project can be fed back through the real normaliser.
 */
import type { JiraClient, JiraResponse } from '../src/core/demoSeed';
import type { JiraIssue } from '../src/engine';

interface FakeIssue {
  id: string;
  key: string;
  project: string;
  summary: string;
  labels: string[];
  created: string;
  status: { name: string; cat: string };
  resolutiondate?: string;
  comments: { id: string; body: unknown; created: string }[];
  histories: { id: string; created: string; items: { field: string; fromString?: string | null; toString?: string | null }[] }[];
}

export interface FakeJiraOptions {
  canCreateProject?: boolean;
  /** Simulate Jira reading the issueLink body the other way round. */
  reversedLinks?: boolean;
  existingProjects?: string[];
  noDoneTransition?: boolean;
  /** Epoch ms of the first event (defaults to a fixed date so tests are deterministic). */
  startAt?: number;
}

export const ADMIN = { accountId: '557058:admin-1', displayName: 'Site Admin', accountType: 'atlassian' };

export class FakeJira implements JiraClient {
  projects = new Set<string>();
  issues = new Map<string, FakeIssue>();
  links: { id: string; from: string; to: string }[] = []; // "from blocks to"
  calls: string[] = [];
  private t: number;
  private n = 0;
  constructor(public opts: FakeJiraOptions = {}) {
    this.t = opts.startAt ?? Date.parse('2026-12-08T02:00:00.000Z');
    for (const p of opts.existingProjects ?? []) this.projects.add(p);
  }
  private tick(): string {
    this.t += 60_000;
    return new Date(this.t).toISOString().replace('Z', '+0000');
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private ok(data?: unknown, status = 200): JiraResponse<any> {
    return { ok: true, status, data };
  }
  private err(status: number, text = 'nope'): JiraResponse<never> {
    return { ok: false, status, text };
  }
  private history(key: string, items: FakeIssue['histories'][number]['items']): void {
    const i = this.issues.get(key)!;
    i.histories.push({ id: String(++this.n), created: this.tick(), items });
  }

  async request<T = unknown>(method: string, path: string, body?: unknown): Promise<JiraResponse<T>> {
    this.calls.push(`${method} ${path}`);
    const b = (body ?? {}) as Record<string, any>;
    let m: RegExpMatchArray | null;
    if (method === 'GET' && path === '/rest/api/3/myself') return this.ok({ accountId: ADMIN.accountId } as T);
    if ((m = path.match(/^\/rest\/api\/3\/project\/([^/?]+)(\?.*)?$/))) {
      const k = decodeURIComponent(m[1]);
      if (method === 'GET') return this.projects.has(k) ? this.ok({ key: k } as T) : this.err(404);
      if (method === 'DELETE') {
        if (!this.projects.delete(k)) return this.err(404);
        for (const [key, i] of this.issues) if (i.project === k) this.issues.delete(key);
        return this.ok(undefined, 204);
      }
    }
    if (method === 'POST' && path === '/rest/api/3/project') {
      if (!this.opts.canCreateProject) return this.err(403, 'You must have global administrator rights');
      this.projects.add(b.key);
      return this.ok({ key: b.key } as T, 201);
    }
    if (method === 'GET' && /\/issue\/createmeta\/[^/]+\/issuetypes$/.test(path)) {
      return this.ok({ issueTypes: [{ id: '10000', name: 'Epic' }, { id: '10003', name: 'Sub-task', subtask: true }, { id: '10001', name: 'Task' }] } as T);
    }
    if (method === 'POST' && path === '/rest/api/3/issue') {
      const p = b.fields.project.key as string;
      if (!this.projects.has(p)) return this.err(400, 'project');
      const num = [...this.issues.values()].filter((i) => i.project === p).length + 1;
      const key = `${p}-${num}`;
      this.issues.set(key, { id: String(10000 + this.issues.size + 1), key, project: p, summary: b.fields.summary, labels: b.fields.labels ?? [], created: this.tick(), status: { name: 'To Do', cat: 'new' }, comments: [], histories: [] });
      return this.ok({ key } as T, 201);
    }
    if (method === 'POST' && path === '/rest/api/3/issueLink') {
      const [from, to] = this.opts.reversedLinks ? [b.inwardIssue.key, b.outwardIssue.key] : [b.outwardIssue.key, b.inwardIssue.key];
      const id = String(++this.n);
      this.links.push({ id, from, to });
      this.history(to, [{ field: 'Link', fromString: null, toString: `This issue is blocked by ${from}` }]);
      this.history(from, [{ field: 'Link', fromString: null, toString: `This issue blocks ${to}` }]);
      return this.ok(undefined, 201);
    }
    if ((m = path.match(/^\/rest\/api\/3\/issueLink\/(.+)$/)) && method === 'DELETE') {
      const l = this.links.find((x) => x.id === decodeURIComponent(m![1]));
      if (!l) return this.err(404);
      this.links = this.links.filter((x) => x !== l);
      this.history(l.to, [{ field: 'Link', fromString: `This issue is blocked by ${l.from}`, toString: null }]);
      this.history(l.from, [{ field: 'Link', fromString: `This issue blocks ${l.to}`, toString: null }]);
      return this.ok(undefined, 204);
    }
    if ((m = path.match(/^\/rest\/api\/3\/issue\/([^/?]+)\?fields=issuelinks$/))) {
      const k = decodeURIComponent(m[1]);
      const issuelinks = this.links.flatMap((l): Record<string, unknown>[] =>
        l.to === k ? [{ id: l.id, type: { name: 'Blocks' }, inwardIssue: { key: l.from } }] : l.from === k ? [{ id: l.id, type: { name: 'Blocks' }, outwardIssue: { key: l.to } }] : [],
      );
      return this.ok({ fields: { issuelinks } } as T);
    }
    if ((m = path.match(/^\/rest\/api\/3\/issue\/([^/]+)\/comment$/)) && method === 'POST') {
      const i = this.issues.get(decodeURIComponent(m[1]));
      if (!i) return this.err(404);
      i.comments.push({ id: String(++this.n), body: b.body, created: this.tick() });
      return this.ok({ id: String(this.n) } as T, 201);
    }
    if ((m = path.match(/^\/rest\/api\/3\/issue\/([^/]+)\/transitions$/))) {
      const i = this.issues.get(decodeURIComponent(m[1]));
      if (!i) return this.err(404);
      if (method === 'GET') {
        const ts = [{ id: '21', name: 'In Progress', to: { statusCategory: { key: 'indeterminate' } } }];
        if (!this.opts.noDoneTransition) ts.push({ id: '31', name: 'Done', to: { statusCategory: { key: 'done' } } });
        return this.ok({ transitions: ts } as T);
      }
      const from = i.status.name;
      i.status = b.transition.id === '31' ? { name: 'Done', cat: 'done' } : { name: 'In Progress', cat: 'indeterminate' };
      this.history(i.key, [{ field: 'status', fromString: from, toString: i.status.name }]);
      if (i.status.cat === 'done') i.resolutiondate = i.histories.at(-1)!.created;
      return this.ok(undefined, 204);
    }
    if ((m = path.match(/^\/rest\/api\/3\/issue\/([^/?]+)$/)) && method === 'DELETE') {
      return this.issues.delete(decodeURIComponent(m[1])) ? this.ok(undefined, 204) : this.err(404);
    }
    return this.err(400, `fake: unhandled ${method} ${path}`);
  }

  /** The issue as GET /rest/api/3/issue/{key}?expand=changelog returns it (+ its comments). */
  toJiraIssue(key: string, opts: { dropLabels?: boolean } = {}): { issue: JiraIssue; comments: { id: string; author: typeof ADMIN; body: unknown; created: string }[] } {
    const i = this.issues.get(key)!;
    return {
      issue: {
        id: i.id,
        key: i.key,
        fields: {
          summary: i.summary,
          created: i.created,
          resolutiondate: i.resolutiondate ?? null,
          project: { key: i.project },
          reporter: ADMIN,
          assignee: null,
          status: { name: i.status.name, statusCategory: { key: i.status.cat } },
          labels: opts.dropLabels ? [] : i.labels,
        },
        changelog: { histories: i.histories.map((h) => ({ ...h, author: ADMIN })) },
      },
      comments: i.comments.map((c) => ({ ...c, author: ADMIN })),
    };
  }
}
