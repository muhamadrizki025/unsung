import { describe, expect, it } from 'vitest';
import { addedSnippet, buildContext, detectDocCare, editSessions, normalizeConfluencePage } from '../src/engine';
import page from './fixtures/confluence-page-versions.json';
import { ctx, pageT, t } from './helpers';

const v = (number: number, authorId: string, createdAt: string, text: string, message?: string, minorEdit = false) => ({ number, authorId, createdAt, text, message, minorEdit });
const long = (n: number, w = 'word'): string => Array.from({ length: n }, (_, i) => `${w}${i}`).join(' ');

describe('S3 doc-care detector', () => {
  it('credits a non-trivial edit by a non-owner, merging the editing session', () => {
    const { timeline, people } = normalizeConfluencePage({ siteUrl: 'https://acme.atlassian.net', spaceKey: 'FIN', ...page });
    const sessions = editSessions(timeline, 60);
    expect(sessions.map((s) => [s.authorId, s.versions.map((x) => x.number)])).toEqual([
      ['u-helper', [2, 3]],
      ['u-typo', [4]],
    ]);
    const ev = detectDocCare(timeline, buildContext({ people: [...people, { accountId: 'u-helper', displayName: 'Lukas Brandt' }, { accountId: 'u-fin-owner', displayName: 'Nadia Hassan' }] }));
    expect(ev).toHaveLength(1);
    const e = ev[0];
    expect(e).toMatchObject({ kind: 'doc-care', helperId: 'u-helper', helpedId: 'u-fin-owner', sourceTitle: 'Expense policy: travel' });
    expect(e.receipt.facts[0]).toMatch(/^v2–v3: \d+ words changed$/);
    expect(e.receipt.quotes.map((q) => q.role)).toEqual(['help', 'outcome', 'ack']);
    expect(e.receipt.quotes[0].text).toBe('Fix per diem table for 2027 rates');
    expect(e.confidence).toBeGreaterThan(0.8);
  });

  it('never credits the owner or creator editing their own page', () => {
    const tl = pageT({ ownerId: 'u-ben', creatorId: 'u-cara', versions: [v(1, 'u-cara', t(1, 9), ''), v(2, 'u-ben', t(2, 9), long(80)), v(3, 'u-cara', t(3, 9), long(160))] });
    expect(detectDocCare(tl, ctx())).toEqual([]);
  });

  it('skips small edits, but accepts mid-size edits with a fix message', () => {
    const tl = (msg?: string) => pageT({ versions: [v(1, 'u-ben', t(1, 9), long(40)), v(2, 'u-ana', t(2, 9), `${long(40)} ${long(15, 'new')}`, msg)] });
    expect(detectDocCare(tl(), ctx())).toEqual([]);
    expect(detectDocCare(tl('Fix outdated steps'), ctx())).toHaveLength(1);
  });

  it('skips minor edits unless they are large', () => {
    const tl = pageT({ versions: [v(1, 'u-ben', t(1, 9), long(40)), v(2, 'u-ana', t(2, 9), `${long(40)} ${long(30, 'x')}`, '', true)] });
    expect(detectDocCare(tl, ctx())).toEqual([]);
  });

  it('addedSnippet finds the first new sentence', () => {
    expect(addedSnippet('Old line one here. Old line two here.', 'Old line one here. A brand new sentence here. Old line two here.')).toBe('A brand new sentence here.');
  });
});
