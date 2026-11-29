import { buildContext, type EngineConfig, type IssueTimeline, type PageTimeline, type Person, type TextItem } from '../src/engine';

export const P = {
  ana: { accountId: 'u-ana', displayName: 'Ana Kovač', firstSeenAt: '2024-01-01T00:00:00.000Z' },
  ben: { accountId: 'u-ben', displayName: 'Ben Ito', firstSeenAt: '2024-01-01T00:00:00.000Z' },
  cara: { accountId: 'u-cara', displayName: 'Cara Diaz', firstSeenAt: '2024-01-01T00:00:00.000Z' },
  dan: { accountId: 'u-dan', displayName: 'Dan Wu', firstSeenAt: '2026-11-20T00:00:00.000Z' },
  bot: { accountId: 'u-bot', displayName: 'Automation for Jira', accountType: 'app' },
} satisfies Record<string, Person>;

export function ctx(config: Partial<EngineConfig> = {}, teams: Record<string, string> = {}, optedOut: string[] = []) {
  return buildContext({ people: Object.values(P), teams, optedOut, config });
}

let n = 0;
export function c(authorId: string, createdAt: string, text: string, extra: Partial<TextItem> = {}): TextItem {
  n++;
  return { id: extra.id ?? `c${n}`, authorId, createdAt, text, mentions: [], url: `https://x.atlassian.net/browse/T-1?focusedCommentId=c${n}`, ...extra };
}

export function issue(partial: Partial<IssueTimeline>): IssueTimeline {
  return {
    source: 'jira',
    id: '1',
    key: 'T-1',
    summary: 'Test issue',
    projectKey: 'T',
    url: 'https://x.atlassian.net/browse/T-1',
    createdAt: '2026-12-01T00:00:00.000Z',
    reporterId: 'u-cara',
    assigneeId: 'u-ben',
    comments: [],
    changes: [],
    ...partial,
  };
}

export function pageT(partial: Partial<PageTimeline>): PageTimeline {
  return {
    source: 'confluence',
    id: 'p1',
    title: 'Doc',
    spaceKey: 'S',
    url: 'https://x.atlassian.net/wiki/p1',
    ownerId: 'u-ben',
    creatorId: 'u-ben',
    versions: [],
    comments: [],
    ...partial,
  };
}

/** ISO time on 2026-12-0D at hour H (UTC). */
export const t = (d: number, h: number, m = 0): string => new Date(Date.UTC(2026, 11, d, h, m)).toISOString();
