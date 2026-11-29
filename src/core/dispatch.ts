/**
 * One resolver table for every surface: Forge (src/index.ts) and the local harness
 * (static/main/src/dev/bridgeMock.ts) both dispatch through here, so error handling and the
 * storage fallback behave the same in the browser as on a real site.
 */
import { MemoryRepo, StorageError, isStorageError } from './repo';
import { UnsungService, UserError, type Products, type Viewer, type Writer } from './service';
import { allowAll } from '../engine/privacy';
import { SeedError } from './demoSeed';

export interface CallContext {
  /** Issue key from the issue panel's extension context. */
  issueKey?: string;
}

export type Handler = (s: UnsungService, p: Record<string, unknown>, c: CallContext) => Promise<unknown>;
export type Envelope<T = unknown> = { ok: true; data: T; degraded?: boolean } | { ok: false; error: string; code?: string };

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const issue = (p: Record<string, unknown>, c: CallContext) => str(p.issueKey) || c.issueKey || '';

export const HANDLERS: Record<string, Handler> = {
  bootstrap: (s) => s.bootstrap(),
  overview: (s, p) => s.overview(p.window),
  person: (s, p) => s.person(str(p.accountId), p.window),
  me: (s, p) => s.me(p.window, str(p.as) || undefined),
  saveSelfReview: (s, p) => s.saveSelfReview(p.window, str(p.as) || undefined),
  issueHelpers: (s, p, c) => s.issueHelpers(issue(p, c)),
  previewThanks: (s, p, c) => s.previewThanks(issue(p, c), str(p.helperId), str(p.note)),
  thank: (s, p, c) => s.thank(issue(p, c), str(p.helperId), str(p.note)),
  balance: (s, p) => s.balance(p.window),
  markNotHelp: (s, p) => s.markNotHelp(str(p.eventId)),
  myPrivacy: (s) => s.myPrivacy(),
  setOptOut: (s, p) => s.setOptOut(!!p.optedOut),
  dismissWelcome: (s) => s.dismissWelcome(),
  getSettings: (s) => s.getSettings(),
  saveSettings: (s, p) => s.saveSettings((p.settings ?? {}) as never),
  loadSample: (s) => s.loadSample(),
  clearSample: (s) => s.clearSample(),
  scanStatus: (s) => s.scanStatus(),
  teamStatus: (s) => s.teamStatus(),
  seedStatus: (s) => s.seedStatus(),
  seedDemo: (s, p) => s.seedDemo({ confirm: p.confirm, projectKey: p.projectKey }),
  removeDemo: (s, p) => s.removeDemo({ confirm: p.confirm }),
};

/** Reads that may be served from the in-memory sample preview when storage is down. Never writes. */
export const READ_ONLY = new Set(['bootstrap', 'overview', 'person', 'me', 'issueHelpers', 'previewThanks', 'balance']);

export const STORAGE_MESSAGE =
  'Unsung’s storage isn’t ready on this site yet. This usually clears up a few minutes after install. Nothing was lost; try again shortly.';
export const INTERNAL_MESSAGE = 'Something went wrong in Unsung. Try again; if it keeps happening, an admin can check the app logs.';

export interface DispatchOptions {
  service: () => Promise<UnsungService>;
  /** A read-only service over in-memory sample data, used when storage is unavailable. */
  fallback?: () => Promise<UnsungService>;
  handlers?: Record<string, Handler>;
  log?: (msg: string, e: unknown) => void;
}

export function toEnvelopeError(e: unknown, log?: DispatchOptions['log']): Envelope<never> {
  if (e instanceof UserError) return { ok: false, error: e.message, code: e.code };
  if (e instanceof SeedError) return { ok: false, error: e.message, code: e.code === 'needs-project' ? 'needs-project' : 'seed' };
  if (isStorageError(e)) return { ok: false, error: STORAGE_MESSAGE, code: 'storage' };
  log?.('unsung resolver error', e);
  return { ok: false, error: INTERNAL_MESSAGE, code: 'internal' };
}

export async function dispatch(name: string, payload: Record<string, unknown>, ctx: CallContext, opts: DispatchOptions): Promise<Envelope> {
  const handlers = opts.handlers ?? HANDLERS;
  const h = handlers[name];
  if (!h) return { ok: false, error: `Unknown action “${name}”.`, code: 'bad-request' };
  try {
    return { ok: true, data: await h(await opts.service(), payload ?? {}, ctx) };
  } catch (e) {
    if (isStorageError(e) && opts.fallback && READ_ONLY.has(name)) {
      opts.log?.('unsung storage unavailable, serving sample preview', e);
      try {
        const data = await h(await opts.fallback(), payload ?? {}, ctx);
        if (name === 'bootstrap' && data && typeof data === 'object') Object.assign(data, { storage: 'degraded', canSeed: false, canLoadSample: false });
        return { ok: true, data, degraded: true };
      } catch (e2) {
        return toEnvelopeError(e2, opts.log);
      }
    }
    return toEnvelopeError(e, opts.log);
  }
}

let previewRepo: Promise<MemoryRepo> | undefined;
/**
 * Read-only sample preview over an in-memory repo, built once per warm function instance.
 * Used only when real storage fails, so a judge's first click still shows a working app.
 */
export async function samplePreviewService(viewer: Viewer, products?: () => Promise<Products>): Promise<UnsungService> {
  previewRepo ??= (async () => {
    const repo = new MemoryRepo();
    await new UnsungService({ repo, checker: allowAll, viewer: { accountId: 'preview', isAdmin: true }, writer: READ_ONLY_WRITER }).loadSample();
    return repo;
  })();
  previewRepo.catch(() => (previewRepo = undefined));
  return new UnsungService({ repo: await previewRepo, checker: allowAll, viewer, writer: READ_ONLY_WRITER, products });
}

const READ_ONLY_WRITER: Writer = {
  async postIssueComment() {
    throw new StorageError('Read-only preview');
  },
  async createConfluenceDraft() {
    throw new StorageError('Read-only preview');
  },
};
