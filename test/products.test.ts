import { describe, expect, it } from 'vitest';
import { productsFromConfluenceProbe } from '../src/core/products';

describe('detectProducts: reading the Confluence probe', () => {
  it('200 = Confluence on and reachable', () => expect(productsFromConfluenceProbe(200)).toEqual({ confluence: true, confluenceState: 'on' }));
  it.each([401, 403])('%s = Confluence is on the site but the app is not installed there: treated as off, and said so', (s) =>
    expect(productsFromConfluenceProbe(s)).toEqual({ confluence: false, confluenceState: 'not-installed' }),
  );
  it.each([404, 500, 'error' as const])('%s = no Confluence on this site', (s) => expect(productsFromConfluenceProbe(s)).toEqual({ confluence: false, confluenceState: 'absent' }));
});

describe('Confluence present but app not installed: the service treats it as off', () => {
  it('bootstrap reports the state and a self-review draft save is refused with a clear message', async () => {
    const { MemoryRepo } = await import('../src/core/repo');
    const { UnsungService } = await import('../src/core/service');
    const { allowAll } = await import('../src/engine');
    const repo = new MemoryRepo();
    const svc = new UnsungService({ repo, checker: allowAll, viewer: { accountId: 'u-admin', isAdmin: true }, writer: {} as never, products: async () => productsFromConfluenceProbe(403) });
    expect((await svc.bootstrap()).products).toEqual({ confluence: false, confluenceState: 'not-installed' });
    await repo.saveSettings({ ...(await repo.getSettings()), sampleMode: false, selfReviewSpaceKey: 'TEAM' });
    await expect(svc.saveSelfReview('quarter')).rejects.toThrow(/Copy the markdown/);
  });
});
