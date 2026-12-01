import { beforeEach, describe, expect, it } from 'vitest';
import { UnsungService, UserError, type Writer } from '../src/core/service';
import { MemoryRepo } from '../src/core/repo';
import { sanitizeSettings, DEFAULT_SETTINGS } from '../src/core/settings';
import { allowAll, type PermissionChecker } from '../src/engine';
import { PERSONAS } from '../src/sample/dataset';

const now = () => new Date('2026-12-10T09:00:00Z');
const posted: { issueKey: string; adf: unknown }[] = [];
const drafts: { space: string; title: string; storage: string }[] = [];
const writer: Writer = {
  async postIssueComment(issueKey, adf) {
    posted.push({ issueKey, adf });
    return { id: 'c1', url: `https://x/browse/${issueKey}?focusedCommentId=c1` };
  },
  async createConfluenceDraft(space, title, storage) {
    drafts.push({ space, title, storage });
    return { id: 'p1', url: 'https://x/wiki/p1' };
  },
};

function svc(repo: MemoryRepo, viewerId = 'u-admin', isAdmin = true, checker: PermissionChecker = allowAll) {
  return new UnsungService({ repo, checker, viewer: { accountId: viewerId, isAdmin }, writer, now });
}

let repo: MemoryRepo;
beforeEach(async () => {
  posted.length = 0;
  drafts.length = 0;
  repo = new MemoryRepo();
  await svc(repo).loadSample();
});

describe('UnsungService in sample mode', () => {
  it('bootstraps with personas, teams and data', async () => {
    const b = await svc(repo).bootstrap();
    expect(b).toMatchObject({ sampleMode: true, hasData: true, canSeeBalance: true, defaultPersona: PERSONAS.priya.id });
    expect(b.personas).toHaveLength(9);
    expect(b.teams).toEqual(['Payments', 'Platform', 'Customer Care', 'People Ops']);
  });

  it('serves the overview with the spotlight reveal', async () => {
    const o = await svc(repo).overview('sprint');
    expect(o.spotlight?.displayName).toBe('Priya Raman');
    expect(o.people.some((p) => p.displayName === 'Automation for Jira')).toBe(false);
  });

  it('falls back to a known sample issue in the issue panel and names every quoted person', async () => {
    const r = await svc(repo).issueHelpers('XYZ-1');
    expect(r.issueKey).toBe('PAY-212');
    expect(r.helpers.map((h) => h.person.displayName)).toEqual(['Ana Kovač', 'Priya Raman']);
    expect(r.names[PERSONAS.diego.id]).toBe('Diego Alvarez');
  });

  it('simulates thanks in sample mode: records it, posts nothing', async () => {
    const s = svc(repo);
    const r = await s.thank('PAY-212', PERSONAS.priya.id, 'Saved the release {{@evil|x}}');
    expect(r).toMatchObject({ posted: false, simulated: true });
    expect(r.preview).toContain('Saved the release @evil|x');
    expect(posted).toHaveLength(0);
    expect((await s.issueHelpers('PAY-212')).helpers.find((h) => h.person.accountId === PERSONAS.priya.id)?.thankedByMe).toBe(true);
  });

  it('me() lets the viewer pick a persona and drafts a self-review', async () => {
    const me = await svc(repo).me('sprint', PERSONAS.grace.id);
    expect(me.accountId).toBe(PERSONAS.grace.id);
    expect(me.draft.title).toContain('Grace Okafor');
    expect((await svc(repo).saveSelfReview('sprint')).simulated).toBe(true);
  });

  it('markNotHelp removes an event everywhere', async () => {
    const s = svc(repo);
    const before = await s.person(PERSONAS.priya.id, 'sprint');
    await s.markNotHelp(before.given[0].id);
    const after = await s.person(PERSONAS.priya.id, 'sprint');
    expect(after.given.length).toBe(before.given.length - 1);
  });

  it('opt-out hides the viewer from every view', async () => {
    const priya = svc(repo, PERSONAS.priya.id, false);
    await priya.setOptOut(true);
    expect(await priya.myPrivacy()).toEqual({ optedOut: true });
    const o = await svc(repo).overview('quarter');
    expect(o.people.some((p) => p.accountId === PERSONAS.priya.id)).toBe(false);
    expect(o.graph.edges.some((e) => e.from === PERSONAS.priya.id || e.to === PERSONAS.priya.id)).toBe(false);
  });

  it('goToHelpers answers topic questions', async () => {
    const r = await svc(repo).goToHelpers('refund');
    expect(r[0].displayName).toBe('Priya Raman');
  });
});

describe('UnsungService with live data', () => {
  beforeEach(async () => {
    await svc(repo).clearSample();
    // Seed "live" events by copying sample events as non-sample.
    const sample = new MemoryRepo();
    await svc(sample).loadSample();
    for (const e of sample.events.values()) repo.events.set(e.id, { ...e, sample: false });
    await repo.upsertPeople(await sample.listPeople());
    await repo.setTeams(sample.teams);
  });

  it('posts the kudos comment as the user and records it', async () => {
    const r = await svc(repo, PERSONAS.diego.id, false).thank('PAY-212', PERSONAS.priya.id);
    expect(r).toMatchObject({ posted: true, simulated: false });
    expect(posted[0].issueKey).toBe('PAY-212');
    expect(JSON.stringify(posted[0].adf)).toContain(`"id":"${PERSONAS.priya.id}"`);
    expect(JSON.stringify(posted[0].adf)).not.toContain('Credited with Unsung');
  });

  it('adds the credit line only when the admin opted in', async () => {
    await svc(repo).saveSettings({ ...(await repo.getSettings()), thanksFooter: true });
    await svc(repo, PERSONAS.diego.id, false).thank('PAY-212', PERSONAS.priya.id);
    expect(JSON.stringify(posted[0].adf)).toContain('Credited with Unsung');
    expect(sanitizeSettings({}).thanksFooter).toBe(false);
  });

  it('refuses self-thanks', async () => {
    await expect(svc(repo, PERSONAS.priya.id, false).thank('PAY-212', PERSONAS.priya.id)).rejects.toBeInstanceOf(UserError);
  });

  it('applies viewer permissions: hidden Confluence pages are redacted', async () => {
    const noConf: PermissionChecker = { visibleSources: async (t, ids) => new Set(t === 'jira' ? ids : []) };
    const p = await svc(repo, PERSONAS.mei.id, false, noConf).person(PERSONAS.priya.id, 'sprint');
    const docs = p.given.filter((e) => e.kind === 'doc-care');
    expect(docs.length).toBeGreaterThan(0);
    expect(docs.every((e) => e.redacted && e.receipt.quotes.length === 0)).toBe(true);
  });

  it('limits the balance view to admins by default', async () => {
    await expect(svc(repo, PERSONAS.mei.id, false).balance('sprint')).rejects.toMatchObject({ code: 'forbidden' });
    expect((await svc(repo).balance('sprint')).length).toBe(4);
  });

  it('only people involved (or admins) can mark not-help', async () => {
    const ev = [...repo.events.values()].find((e) => e.helperId === PERSONAS.priya.id)!;
    await expect(svc(repo, 'u-stranger', false).markNotHelp(ev.id)).rejects.toMatchObject({ code: 'forbidden' });
    await expect(svc(repo, ev.helpedId, false).markNotHelp(ev.id)).resolves.toEqual({ ok: true });
  });

  it('needs a configured space to save a self-review, then creates a draft', async () => {
    const s = svc(repo, PERSONAS.priya.id, false);
    await expect(s.saveSelfReview('sprint')).rejects.toMatchObject({ code: 'not-configured' });
    await repo.saveSettings({ ...(await repo.getSettings()), selfReviewSpaceKey: 'TEAM' });
    const r = await s.saveSelfReview('sprint');
    expect(r.simulated).toBe(false);
    expect(drafts[0]).toMatchObject({ space: 'TEAM' });
    expect(drafts[0].storage).toContain('<h2>Unblocking teammates</h2>');
  });

  it('settings are admin-only and sanitised', async () => {
    await expect(svc(repo, 'u-x', false).saveSettings({})).rejects.toMatchObject({ code: 'forbidden' });
    const saved = await svc(repo).saveSettings({ engine: { ...DEFAULT_SETTINGS.engine, minConfidence: 7, blockedStatuses: ['Waiting for Legal'] }, managerView: 'nope' as never });
    expect(saved.engine.minConfidence).toBe(1);
    expect(saved.engine.blockedStatuses).toEqual(['waiting for legal']);
    expect(saved.managerView).toBe('admins');
  });

  it('replaceEventsForSource keeps not-help feedback across rescans', async () => {
    const ev = [...repo.events.values()][0];
    await repo.setEventStatus(ev.id, 'not-help');
    await repo.replaceEventsForSource(ev.sourceType, ev.sourceId, [{ ...ev, status: 'active' }], false);
    expect((await repo.getEvent(ev.id))?.status).toBe('not-help');
  });
});

describe('sanitizeSettings', () => {
  it('clamps and normalises', () => {
    const s = sanitizeSettings({ lookbackDays: 9999, scanProjects: [' pay ', ''], twgTeamsQueryKey: '  key  ' });
    expect(s.lookbackDays).toBe(365);
    expect(s.scanProjects).toEqual(['PAY']);
    expect(s.twgTeamsQueryKey).toBe('key');
  });
});
