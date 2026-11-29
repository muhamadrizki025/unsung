/** Builders that produce raw Jira REST v3 / Confluence REST v2 shaped payloads. */
import type { ConfComment, ConfPage, ConfVersion, JiraIssue, JiraUser } from '../engine';
import { adfDoc } from '../engine/normalize/adf';

export interface Persona {
  id: string;
  displayName: string;
  team: string;
  role: string;
  /** Days before the anchor they joined. */
  joinedDaysAgo: number;
  accountType?: string;
}

export type Clock = (daysAgo: number, hour?: number, minute?: number) => string;

export function makeClock(anchor: Date): Clock {
  // Anchor to the top of the hour so the dataset is stable within an hour.
  const base = Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), anchor.getUTCDate());
  return (daysAgo, hour = 9, minute = 0) => new Date(base - daysAgo * 86_400_000 + hour * 3_600_000 + minute * 60_000).toISOString().replace('Z', '+0000');
}

export const user = (p: Persona): JiraUser => ({ accountId: p.id, displayName: p.displayName, accountType: p.accountType ?? 'atlassian' });

export interface CommentSpec {
  by: Persona;
  at: string;
  /** Text; mentions as {{@accountId|Name}}, or use m(persona). */
  text: string;
}
export const m = (p: Persona): string => `{{@${p.id}|${p.displayName}}}`;

export interface ChangeSpec {
  by: Persona;
  at: string;
  field: 'status' | 'Flagged' | 'Link' | 'assignee' | 'resolution';
  from?: string | null;
  to?: string | null;
  fromId?: string | null;
  toId?: string | null;
}

let seq = 10000;
export function resetSeq(): void {
  seq = 10000;
}

export function issue(spec: {
  key: string;
  summary: string;
  reporter: Persona;
  assignee?: Persona;
  created: string;
  resolved?: string;
  status: string;
  statusCategory: 'new' | 'indeterminate' | 'done';
  comments?: CommentSpec[];
  changes?: ChangeSpec[];
}): JiraIssue {
  const project = spec.key.split('-')[0];
  const id = String(seq++);
  return {
    id,
    key: spec.key,
    fields: {
      summary: spec.summary,
      created: spec.created,
      resolutiondate: spec.resolved ?? null,
      project: { key: project },
      reporter: user(spec.reporter),
      assignee: spec.assignee ? user(spec.assignee) : null,
      status: { name: spec.status, statusCategory: { key: spec.statusCategory } },
      comment: {
        comments: (spec.comments ?? []).map((c) => ({ id: String(seq++), author: user(c.by), created: c.at, body: adfDoc(c.text.split('\n\n')) })),
      },
    },
    changelog: {
      histories: (spec.changes ?? []).map((c) => ({
        id: String(seq++),
        author: user(c.by),
        created: c.at,
        items: [
          {
            field: c.field,
            fieldtype: 'jira',
            from: c.fromId ?? null,
            fromString: c.from ?? null,
            to: c.toId ?? null,
            toString: c.to ?? null,
          },
        ],
      })),
    },
  };
}

export interface RawPage {
  spaceKey: string;
  page: ConfPage;
  versions: ConfVersion[];
  bodies: Record<number, string>;
  comments: ConfComment[];
}

export function page(spec: {
  id: string;
  title: string;
  spaceKey: string;
  creator: Persona;
  owner?: Persona;
  versions: { by: Persona; at: string; message?: string; body: string; minor?: boolean }[];
  comments?: { by: Persona; at: string; html: string; parent?: string; id?: string }[];
}): RawPage {
  return {
    spaceKey: spec.spaceKey,
    page: {
      id: spec.id,
      title: spec.title,
      authorId: spec.creator.id,
      ownerId: (spec.owner ?? spec.creator).id,
      createdAt: spec.versions[0].at,
      _links: { webui: `/spaces/${spec.spaceKey}/pages/${spec.id}/${encodeURIComponent(spec.title.replace(/\s+/g, '+'))}` },
    },
    versions: spec.versions.map((v, i) => ({ number: i + 1, authorId: v.by.id, createdAt: v.at, message: v.message ?? '', minorEdit: v.minor ?? false })),
    bodies: Object.fromEntries(spec.versions.map((v, i) => [i + 1, v.body])),
    comments: (spec.comments ?? []).map((c) => ({
      id: c.id ?? String(seq++),
      parentCommentId: c.parent,
      version: { authorId: c.by.id, createdAt: c.at },
      body: { storage: { value: c.html } },
    })),
  };
}

export const mentionHtml = (p: Persona): string => `<ac:link><ri:user ri:account-id="${p.id}" /></ac:link>`;
