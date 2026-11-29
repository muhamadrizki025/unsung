import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRepo, StorageError } from '../src/core/repo';
import { UnsungService, type Writer } from '../src/core/service';
import * as actions from '../src/core/actions';
import { allowAll, type PermissionChecker } from '../src/engine';
import { PERSONAS } from '../src/sample/dataset';

const now = () => new Date('2026-12-10T09:00:00Z');
let posted: unknown[] = [];
const writer: Writer = {
  async postIssueComment(k) {
    posted.push(k);
    return { id: 'c', url: `https://x/browse/${k}` };
  },
  async createConfluenceDraft() {
    return { id: 'p', url: 'https://x/wiki/p' };
  },
};
let repo: MemoryRepo;
const svc = (checker: PermissionChecker = allowAll, accountId = PERSONAS.diego.id) => new UnsungService({ repo, checker, viewer: { accountId, isAdmin: true }, writer, now });

beforeEach(async () => {
  posted = [];
  repo = new MemoryRepo();
  await svc().loadSample();
});

describe('Rovo actions only hand the agent real receipts', () => {
  it('get-help-given: every event carries a receipt id, a link and named evidence; sample data is disclosed', async () => {
    const r = await actions.helpGiven(svc(), { accountId: PERSONAS.priya.id, window: 'sprint' });
    expect(r.person).toBe('Priya Raman');
    expect(r.dataSource).toBe('sample');
    expect(r.sampleNote).toMatch(/SAMPLE/);
    expect(r.rule).toBe(actions.CITATION_RULE);
    expect(r.events.length).toBeGreaterThan(0);
    const all = await repo.listEvents({ sample: true });
    const real = new Map(all.map((e) => [e.id, e]));
    for (const e of r.events) {
      const src = real.get(e.receiptId);
      expect(src, 'receipt must exist').toBeDefined();
      expect(e.link).toBe(src!.url);
      expect(e.helper).toBe('Priya Raman');
      expect(e.evidence!.every((q) => /^[\p{L} .'-]+ \((help|context|ack|outcome)\): “/u.test(q))).toBe(true);
    }
  });

  it('get-help-received lists helpers by name with counts', async () => {
    const r = await actions.helpReceived(svc(), { accountId: PERSONAS.diego.id, window: 'quarter' });
    expect(r.helpers.length).toBeGreaterThan(0);
    expect(r.helpers.reduce((n, h) => n + h.times, 0)).toBe(r.total);
  });

  it('restricted receipts lose title, quotes and link', async () => {
    const none: PermissionChecker = { visibleSources: async () => new Set() };
    await repo.saveSettings({ ...(await repo.getSettings()), sampleMode: false });
    // Move the sample events to "live" so the permission checker applies.
    for (const e of await repo.listEvents({ sample: true })) await repo.replaceEventsForSource(e.sourceType, `${e.sourceId}`, [{ ...e, sample: false }], false);
    const r = await actions.helpGiven(svc(none), { accountId: PERSONAS.priya.id, window: 'quarter' });
    expect(r.dataSource).toBe('live');
    expect(r.events.length).toBeGreaterThan(0);
    for (const e of r.events) {
      expect(e.restricted).toBe(true);
      expect(e.link).toBeUndefined();
      expect(e.evidence).toBeUndefined();
      expect(e.where).toBeUndefined();
    }
  });

  it('says so plainly when nothing is found, instead of returning an empty list silently', async () => {
    const r = await actions.helpGiven(svc(), { accountId: 'nobody', window: 'sprint' });
    expect(r.total).toBe(0);
    expect(r.message).toMatch(/No help found/);
  });

  it('find-go-to-helpers works with or without a topic and returns examples as receipts', async () => {
    const all = (await actions.goToHelpers(svc(), {})) as { topic: string; helpers: { examples: actions.Brief[] }[] };
    expect(all.topic).toBe('everything');
    expect(all.helpers.length).toBeGreaterThan(0);
    const r = (await actions.goToHelpers(svc(), { topic: 'PAY' })) as Awaited<ReturnType<typeof actions.goToHelpers>> & { helpers: { examples: actions.Brief[] }[] };
    expect(r.helpers[0].examples[0].receiptId).toBeTruthy();
  });

  it('draft-thank-you previews without posting; posts only with confirm=true', async () => {
    const preview = (await actions.draftThanks(svc(), { issueKey: 'PAY-212' })) as { previews: { helperAccountId: string; basedOn: actions.Brief[] }[] };
    expect(preview.previews.length).toBe(2);
    expect(preview.previews.every((p) => p.basedOn.length > 0)).toBe(true);
    expect(posted).toHaveLength(0);
    const notConfirmed = await actions.draftThanks(svc(), { issueKey: 'PAY-212', helperAccountId: PERSONAS.priya.id, confirm: 'true' });
    expect('previews' in notConfirmed).toBe(true);
    const done = (await actions.draftThanks(svc(), { issueKey: 'PAY-212', helperAccountId: PERSONAS.priya.id, confirm: true })) as { simulated: boolean; message: string };
    expect(done).toMatchObject({ simulated: true });
    expect(done.message).toMatch(/Sample mode/);
  });

  it('draft-self-review returns markdown whose links are all receipts', async () => {
    const r = (await actions.selfReview(svc(undefined, PERSONAS.priya.id), { window: 'quarter' })) as { markdown: string; receipts: number };
    const urls = new Set((await repo.listEvents({ sample: true })).map((e) => e.url));
    const links = [...r.markdown.matchAll(/\]\((https?:[^)]+)\)/g)].map((m) => m[1]);
    expect(links.length).toBeGreaterThan(0);
    for (const l of links) expect(urls.has(l)).toBe(true);
  });

  it('turns storage failures into a plain error for the agent, never sample data', async () => {
    const r = await actions.runAction(async () => Promise.reject(new StorageError('down')), async () => 'never');
    expect(r).toEqual({ error: expect.stringMatching(/storage/) });
    const log = vi.fn();
    expect(await actions.runAction(async () => svc(), async () => Promise.reject(new Error('secret detail')), log)).toEqual({ error: expect.not.stringMatching(/secret/) });
  });
});
