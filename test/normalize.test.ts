import { describe, expect, it } from 'vitest';
import { adfDoc, adfToText, assigneeAt, normalizeConfluencePage, normalizeJiraIssue, storageToText, type JiraIssue } from '../src/engine';
import linkIssue from './fixtures/jira-issue-blocked-link.json';
import reassigned from './fixtures/jira-issue-reassigned.json';
import page from './fixtures/confluence-page-versions.json';

describe('ADF / storage flattening', () => {
  it('flattens paragraphs, mentions, emoji and code blocks', () => {
    const body = (linkIssue as unknown as JiraIssue).fields.comment!.comments[2].body;
    const { text, mentions } = adfToText(body);
    expect(mentions).toEqual(['557058:bb22']);
    expect(text).toContain('@Sofia Lindqvist I added the entity column');
    expect(text).toContain('`select entity, sum(amount) from ledger_v2_emea group by 1;`');
  });
  it('round-trips adfDoc mentions', () => {
    const doc = adfDoc(['Thanks {{@u1|Ana Kovač}} for this']);
    expect(doc.version).toBe(1);
    expect(adfToText(doc)).toEqual({ text: 'Thanks @Ana Kovač for this', mentions: ['u1'] });
  });
  it('flattens Confluence storage format and collects user mentions', () => {
    const r = storageToText('<p>Hi <ac:link><ri:user ri:account-id="abc" /></ac:link> &amp; team</p><p>Line 2</p>');
    expect(r.mentions).toEqual(['abc']);
    expect(r.text).toBe('Hi @user:abc & team\nLine 2');
  });
});

describe('normalizeJiraIssue', () => {
  const { timeline, people } = normalizeJiraIssue(linkIssue as unknown as JiraIssue, { siteUrl: 'https://acme.atlassian.net/' });
  it('normalises timestamps to UTC and sorts comments', () => {
    expect(timeline.createdAt).toBe('2026-11-20T02:12:44.512Z');
    expect(timeline.comments.map((c) => c.id)).toEqual(['20001', '20002', '20003', '20004']);
    expect(timeline.comments[2].url).toBe('https://acme.atlassian.net/browse/OPS-17?focusedCommentId=20003');
  });
  it('lower-cases change fields and keeps readable link text', () => {
    expect(timeline.changes[0]).toMatchObject({ field: 'link', to: 'This issue is blocked by DATA-301' });
  });
  it('collects people incl. bots with first-seen times', () => {
    const bot = people.find((p) => p.accountId === '557058:ff99');
    expect(bot?.accountType).toBe('app');
    expect(people.find((p) => p.accountId === '557058:cc33')?.firstSeenAt).toBe('2026-11-22T01:30:00.000Z');
  });
  it('replays assignee history (ids, not display names)', () => {
    const r = normalizeJiraIssue(reassigned as unknown as JiraIssue, { siteUrl: 'https://x' }).timeline;
    expect(assigneeAt(r, '2026-11-11T10:00:00.000Z')).toBe('u-old');
    expect(assigneeAt(r, '2026-11-14T10:00:00.000Z')).toBe('u-new');
  });
});

describe('normalizeConfluencePage', () => {
  it('builds versions with plain text and renders mentions with names', () => {
    const { timeline } = normalizeConfluencePage({ siteUrl: 'https://acme.atlassian.net', spaceKey: 'FIN', displayNames: { 'u-helper': 'Lukas Brandt' }, ...page });
    expect(timeline.versions).toHaveLength(4);
    expect(timeline.versions[1].text).toContain('Indonesia 45 USD');
    expect(timeline.url).toBe('https://acme.atlassian.net/wiki/spaces/FIN/pages/65537/Expense+policy+travel');
    expect(timeline.comments[0].text).toBe('Thank you @Lukas Brandt for bringing this up to date!');
    expect(timeline.comments[0].mentions).toEqual(['u-helper']);
  });
});
