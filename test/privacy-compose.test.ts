import { describe, expect, it } from 'vitest';
import { adfToText, allowAll, applyPrivacy, buildSelfReview, buildThankYou, isSampleUrl, makeWindow, type PermissionChecker } from '../src/engine';
import { scanSample } from '../src/sample/load';
import { PERSONAS } from '../src/sample/dataset';

const anchor = new Date('2026-12-10T09:00:00Z');
const s = scanSample(anchor);
const priya = s.people.find((p) => p.accountId === PERSONAS.priya.id)!;

describe('applyPrivacy', () => {
  it('drops opted-out people and not-help events', async () => {
    const marked = s.events.map((e, i) => (i === 0 ? { ...e, status: 'not-help' as const } : e));
    const out = await applyPrivacy(marked, { optedOut: new Set([PERSONAS.grace.id]), checker: allowAll });
    expect(out.length).toBeLessThan(s.events.length - 1);
    expect(out.some((e) => e.helperId === PERSONAS.grace.id || e.helpedId === PERSONAS.grace.id)).toBe(false);
    expect(out.some((e) => e.id === s.events[0].id)).toBe(false);
  });

  it('redacts receipts from sources the viewer cannot open, but keeps the credit', async () => {
    const noConfluence: PermissionChecker = { visibleSources: async (type, ids) => new Set(type === 'jira' ? ids : []) };
    const out = await applyPrivacy(s.events, { optedOut: new Set(), checker: noConfluence });
    expect(out).toHaveLength(s.events.length);
    const docs = out.filter((e) => e.kind === 'doc-care');
    expect(docs.length).toBeGreaterThan(0);
    for (const d of docs) {
      expect(d.redacted).toBe(true);
      expect(d.receipt.quotes).toEqual([]);
      expect(d.url).toBe('');
      expect(JSON.stringify(d.receipt)).not.toMatch(/runbook|Argo/i);
    }
    expect(out.filter((e) => e.sourceType === 'jira').every((e) => !e.redacted)).toBe(true);
  });
});

describe('buildSelfReview', () => {
  const d = buildSelfReview({ person: priya, events: s.events, people: s.people, window: makeWindow('sprint', anchor) });
  it('groups help into themed sections with links to every receipt', () => {
    expect(d.title).toBe('Self-review draft: Priya Raman, this sprint');
    expect(d.sections.map((x) => x.heading)).toEqual(['Unblocking teammates', 'Answering questions', 'Improving shared documentation', 'Beyond my own team']);
    expect(d.summary).toBe('Beyond my own tickets, I helped 7 people across 3 teams, 10 times in total. Every receipt below links to the issue or page where it happened.');
    expect(d.markdown).toContain('[Unblocked Diego on PAY-212');
    expect(d.eventCount).toBe(10);
  });
  it('keeps people’s names capitalised in receipt facts', () => {
    expect(d.markdown).not.toMatch(/: (ana|lena|diego|priya|tomas|mei|jonas|grace) /);
    expect(d.markdown).toMatch(/: [A-Z][a-z]+ (confirmed it helped|acknowledged it|said thanks)/);
  });
  it('names a page owner once, not twice', () => {
    const docLines = d.markdown.split('\n').filter((l) => l.includes('(owned by'));
    expect(docLines.length).toBeGreaterThan(0);
    for (const l of docLines) {
      expect(l).not.toMatch(/page owned by/i);
      const owner = /\(owned by (\p{L}+)\)/u.exec(l)![1];
      expect(l.split(owner).length - 1, l).toBe(1 + (l.includes(`${owner} said thanks`) ? 1 : 0));
    }
  });
  it('never lists the same receipt twice: cross-team and new-joiner help are one summary line each', () => {
    const urls = [...d.markdown.matchAll(/\]\((https?:[^)]+)\)/g)].map((m) => m[1]);
    expect(urls.length).toBeGreaterThan(0);
    expect(new Set(urls).size).toBe(urls.length);
    const beyond = d.sections.find((x) => x.heading === 'Beyond my own team')!;
    expect(beyond.bullets.every((b) => !b.url)).toBe(true);
    expect(beyond.bullets.map((b) => b.text).join(' ')).toMatch(/went to another team/);
    expect(beyond.bullets.map((b) => b.text).join(' ')).toMatch(/new joiner/);
    const hrefs = [...d.storage.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
  it('names only the products its receipts came from (no Confluence claim on a Jira-only site)', () => {
    expect(d.markdown).toContain('from Jira and Confluence activity');
    const jiraOnly = buildSelfReview({ person: priya, events: s.events.filter((e) => e.sourceType === 'jira'), people: s.people, window: makeWindow('sprint', anchor) });
    expect(jiraOnly.markdown).toContain('from Jira activity');
    expect(jiraOnly.markdown + jiraOnly.storage).not.toMatch(/Confluence/);
  });
  it('produces safe Confluence storage format', () => {
    expect(d.storage).toContain('<h2>Unblocking teammates</h2>');
    expect(d.storage).not.toMatch(/<script/i);
    expect(d.storage).toContain('<blockquote><p>');
  });
  it('excludes redacted events', () => {
    const red = s.events.map((e) => ({ ...e, redacted: true }));
    expect(buildSelfReview({ person: priya, events: red, people: s.people, window: makeWindow('sprint', anchor) }).eventCount).toBe(0);
  });
});

describe('buildThankYou', () => {
  it('writes an ADF comment that @mentions the helper and quotes the help', () => {
    const events = s.events.filter((e) => e.sourceKey === 'PAY-212' && e.helperId === priya.accountId);
    const ty = buildThankYou({ helper: priya, events, note: 'Retries are clean.' });
    const { text, mentions } = adfToText(ty.adf);
    expect(mentions).toEqual([priya.accountId]);
    expect(text).toContain('Thank you @Priya Raman for unblocking this. Retries are clean.');
    expect(ty.preview).toContain('“The key needs the merchant prefix');
    expect(ty.preview).not.toContain('{{@');
  });
  it('posts no "Credited with Unsung" footer unless the admin turns it on', () => {
    const events = s.events.filter((e) => e.sourceKey === 'PAY-212' && e.helperId === priya.accountId);
    const plain = buildThankYou({ helper: priya, events, note: 'Retries are clean.' });
    expect(adfToText(plain.adf).text).not.toMatch(/Unsung/);
    expect(plain.preview.trim().split('\n').pop()).toMatch(/^“/); // ends with the quote, i.e. the user's own content
    expect(buildThankYou({ helper: priya, events, footer: true }).preview).toMatch(/Credited with Unsung/);
  });
});

describe('sample links', () => {
  it('every sample receipt points at the fictional sample site, which the UI shows as a non-clickable label', () => {
    expect(s.events.length).toBeGreaterThan(0);
    for (const e of s.events) expect(isSampleUrl(e.url), e.url).toBe(true);
    expect(isSampleUrl('https://acme.atlassian.net/browse/PAY-1')).toBe(false);
    expect(isSampleUrl('https://unsung-sample.atlassian.net.evil.com/x')).toBe(false);
    expect(isSampleUrl(undefined)).toBe(false);
  });
});
