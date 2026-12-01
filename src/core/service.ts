/**
 * Application service: every resolver, Rovo action and MCP tool goes through here.
 * Pure orchestration over ports (Repo, PermissionChecker, Writer), so it runs unchanged in
 * Forge, in vitest and in the browser dev harness.
 */
import {
  applyPrivacy,
  buildSelfReview,
  buildThankYou,
  eventsFor,
  goToHelpers,
  makeWindow,
  summarize,
  teamBalance,
  type AccountId,
  type HelpEvent,
  type Overview,
  type PermissionChecker,
  type Person,
  type PersonSummary,
  type SelfReviewDraft,
  type TeamBalance,
  type WindowKey,
} from '../engine';
import { TEAMS_KV, type Repo, type ScanStatus, type TeamRefresh } from './repo';
import { isDemoId } from '../engine/demo';

export interface TeamStatus {
  fromGraph: number;
  fromProjects: number;
  /** 'curated' = Teamwork Graph atlassianUserInTeams, no setup; 'persisted-query' = the admin's query key. */
  method: 'curated' | 'persisted-query';
  last?: TeamRefresh;
}
import { sanitizeSettings, type AppSettings } from './settings';
import { scanSample } from '../sample/load';
import { PERSONAS, TEAMS } from '../sample/dataset';
import { DEMO_CAST, DEMO_TEAMS, demoPerson } from '../engine/demo';
import { describeSeed, newSeedState, removeSeed, runSeed, type JiraClient, type SeedState } from './demoSeed';

export interface Viewer {
  accountId: AccountId;
  isAdmin: boolean;
}

export interface Writer {
  postIssueComment(issueKey: string, adf: unknown): Promise<{ id: string; url?: string }>;
  createConfluenceDraft(spaceKey: string, title: string, storage: string): Promise<{ id: string; url?: string }>;
}

export interface Products {
  /** Confluence is on this site and reachable by the app. False on Jira-only installs. */
  confluence: boolean;
  /**
   * Why: 'on'; 'not-installed' = the site has Confluence but the app was installed on Jira only;
   * 'absent' = no Confluence on the site. Missing = unknown (older callers), read `confluence`.
   */
  confluenceState?: 'on' | 'not-installed' | 'absent';
}

export interface ServiceDeps {
  repo: Repo;
  checker: PermissionChecker;
  viewer: Viewer;
  writer: Writer;
  now?: () => Date;
  /** Which Atlassian products the app can reach. Defaults to Jira + Confluence. */
  products?: () => Promise<Products>;
  /** Jira REST as the signed-in user (the admin), for the demo seeder. Absent = seeding unavailable. */
  jiraAsUser?: JiraClient;
  /** Called with the issue keys a finished seed created, so they get scanned right away. */
  onSeeded?: (issueKeys: string[]) => Promise<void>;
  /** Time budget for one seed call (ms). */
  seedBudgetMs?: number;
}

export const SEED_KEY = 'demo:seed';
export const onboardedKey = (accountId: string) => `onboarded:${accountId}`;
/** Fewer live help events than this and the UI offers sample data / the demo seed next to them. */
export const LOW_DATA_THRESHOLD = 5;

export interface SeedView {
  state: SeedState;
  plan: ReturnType<typeof describeSeed>;
  available: boolean;
}

export class UserError extends Error {
  constructor(
    message: string,
    public code: 'forbidden' | 'not-found' | 'bad-request' | 'not-configured' | 'needs-confirm' | 'needs-project' = 'bad-request',
  ) {
    super(message);
  }
}

const SAMPLE_IDS = new Set<string>(Object.values(PERSONAS).map((p) => p.id));
const WINDOWS: WindowKey[] = ['sprint', 'month', 'quarter'];
const asWindow = (w: unknown): WindowKey => (WINDOWS.includes(w as WindowKey) ? (w as WindowKey) : 'sprint');

export interface Bootstrap {
  viewer: Viewer & { displayName: string };
  sampleMode: boolean;
  hasData: boolean;
  scan: ScanStatus;
  canSeeBalance: boolean;
  personas: { accountId: string; displayName: string; team: string; role: string }[];
  defaultPersona?: string;
  teams: string[];
  products: Products;
  /** The viewer has dismissed (or finished) the first-run welcome. */
  onboarded: boolean;
  /** 'degraded' = storage unavailable; the dispatcher served a read-only sample preview. */
  storage: 'ok' | 'degraded';
  /** Active live events (sample excluded), for the low-data state. */
  liveEvents: number;
  lowData: boolean;
  canLoadSample: boolean;
  /** Admin + a user-scoped Jira client: the "Seed demo project" action is offered. */
  canSeed: boolean;
  demoSeeded: boolean;
}

export class UnsungService {
  private now: () => Date;
  constructor(private deps: ServiceDeps) {
    this.now = deps.now ?? (() => new Date());
  }

  private get repo(): Repo {
    return this.deps.repo;
  }

  private async sampleMode(): Promise<boolean> {
    return (await this.repo.getSettings()).sampleMode;
  }

  /** Visible events for the current viewer (opt-out, not-help and permission filtering applied). */
  private async visibleEvents(q: { from?: string; to?: string; sourceKey?: string; accountId?: string } = {}): Promise<HelpEvent[]> {
    const sample = await this.sampleMode();
    const [events, optedOut] = await Promise.all([this.repo.listEvents({ sample, ...q }), this.repo.getOptOuts()]);
    return applyPrivacy(events, { optedOut, checker: sample ? { visibleSources: async (_t, ids) => new Set(ids) } : this.deps.checker });
  }

  private async context(): Promise<{ people: Person[]; teams: Record<string, string>; sample: boolean }> {
    const [people, teams, sample, optedOut] = await Promise.all([this.repo.listPeople(), this.repo.getTeams(), this.sampleMode(), this.repo.getOptOuts()]);
    return { people: people.filter((p) => !optedOut.has(p.accountId) && p.accountType !== 'app'), teams, sample };
  }

  async products(): Promise<Products> {
    try {
      return (await this.deps.products?.()) ?? { confluence: true };
    } catch {
      return { confluence: false };
    }
  }

  async bootstrap(): Promise<Bootstrap> {
    const [settings, scan, people, products, onboarded, liveEvents, seed] = await Promise.all([
      this.repo.getSettings(),
      this.repo.getScanStatus(),
      this.repo.listPeople(),
      this.products(),
      this.repo.getKv<boolean>(onboardedKey(this.deps.viewer.accountId)),
      this.repo.countEvents(false),
      this.repo.getKv<SeedState>(SEED_KEY),
    ]);
    const shown = settings.sampleMode ? await this.repo.countEvents(true) : liveEvents;
    const me = people.find((p) => p.accountId === this.deps.viewer.accountId);
    return {
      viewer: { ...this.deps.viewer, displayName: me?.displayName ?? 'You' },
      sampleMode: settings.sampleMode,
      hasData: shown > 0,
      scan,
      canSeeBalance: this.canSeeBalance(settings),
      personas: settings.sampleMode ? Object.values(PERSONAS).map(({ id, displayName, team, role }) => ({ accountId: id, displayName, team, role })) : [],
      defaultPersona: settings.sampleMode ? PERSONAS.priya.id : undefined,
      teams: settings.sampleMode ? [...TEAMS] : [...new Set(Object.entries(await this.repo.getTeams()).filter(([id]) => !SAMPLE_IDS.has(id)).map(([, t]) => t))].sort(),
      products,
      onboarded: !!onboarded,
      storage: 'ok',
      liveEvents,
      // After a demo seed the admin chose live data on purpose: don't nag about sample data.
      lowData: !settings.sampleMode && seed?.status !== 'done' && liveEvents > 0 && liveEvents < LOW_DATA_THRESHOLD,
      canLoadSample: this.deps.viewer.isAdmin || liveEvents === 0,
      canSeed: this.deps.viewer.isAdmin && !!this.deps.jiraAsUser,
      demoSeeded: seed?.status === 'done',
    };
  }

  /** First-run welcome: remembered per person, never per site. */
  async dismissWelcome(): Promise<{ onboarded: true }> {
    await this.repo.setKv(onboardedKey(this.deps.viewer.accountId), true);
    return { onboarded: true };
  }

  /** Names for every person Unsung knows (opt-outs and bots excluded) plus the data mode. */
  async directory(): Promise<{ names: Map<string, string>; sample: boolean }> {
    const ctx = await this.context();
    return { names: new Map(ctx.people.map((p) => [p.accountId, p.displayName])), sample: ctx.sample };
  }

  private canSeeBalance(s: AppSettings): boolean {
    if (s.managerView === 'off') return false;
    if (s.managerView === 'everyone' || s.sampleMode) return true;
    return this.deps.viewer.isAdmin;
  }

  async overview(windowKey: unknown): Promise<Overview> {
    const w = makeWindow(asWindow(windowKey), this.now());
    const [events, ctx] = await Promise.all([this.visibleEvents({ from: w.from, to: w.to }), this.context()]);
    const tickets = await this.repo.listTickets({ sample: ctx.sample, from: w.from, to: w.to });
    return summarize({ events, people: ctx.people, teams: ctx.teams, tickets, window: w });
  }

  async person(accountId: string, windowKey: unknown): Promise<{ summary?: PersonSummary; given: HelpEvent[]; received: HelpEvent[] }> {
    if (!accountId) throw new UserError('accountId is required');
    const o = await this.overview(windowKey);
    const events = await this.visibleEvents({ from: o.window.from, to: o.window.to, accountId });
    return {
      summary: o.people.find((p) => p.accountId === accountId),
      given: eventsFor(events, accountId, 'given'),
      received: eventsFor(events, accountId, 'received'),
    };
  }

  /** The viewer's own view. In sample mode the viewer picks a persona to "be". */
  async me(windowKey: unknown, asPersona?: string): Promise<{ accountId: string; summary?: PersonSummary; given: HelpEvent[]; received: HelpEvent[]; draft: SelfReviewDraft }> {
    const sample = await this.sampleMode();
    const accountId = sample ? asPersona || PERSONAS.priya.id : this.deps.viewer.accountId;
    const p = await this.person(accountId, windowKey);
    const ctx = await this.context();
    const person = ctx.people.find((x) => x.accountId === accountId) ?? { accountId, displayName: 'You' };
    const draft = buildSelfReview({ person, events: p.given, people: ctx.people, window: makeWindow(asWindow(windowKey), this.now()) });
    return { accountId, ...p, draft };
  }

  async saveSelfReview(windowKey: unknown, asPersona?: string): Promise<{ url?: string; simulated: boolean; title: string }> {
    const settings = await this.repo.getSettings();
    const { draft } = await this.me(windowKey, asPersona);
    if (settings.sampleMode) return { simulated: true, title: draft.title };
    if (!(await this.products()).confluence) {
      throw new UserError('Confluence isn’t available on this site, so Unsung can’t save a draft page. Copy the markdown instead; it has every link.', 'not-configured');
    }
    if (!settings.selfReviewSpaceKey) throw new UserError('Ask a Jira admin to choose a Confluence space for self-review drafts in Unsung settings.', 'not-configured');
    const page = await this.deps.writer.createConfluenceDraft(settings.selfReviewSpaceKey, draft.title, draft.storage);
    return { url: page.url, simulated: false, title: draft.title };
  }

  async issueHelpers(issueKey: string): Promise<{
    issueKey: string;
    sample: boolean;
    helpers: { person: Person; events: HelpEvent[]; thankedByMe: boolean; thanksCount: number }[];
    names: Record<string, string>;
  }> {
    const sample = await this.sampleMode();
    const key = sample ? (issueKey && (await this.repo.listEvents({ sample, sourceKey: issueKey })).length ? issueKey : 'PAY-212') : issueKey;
    if (!key) throw new UserError('issueKey is required');
    const [events, ctx, thanks] = await Promise.all([this.visibleEvents({ sourceKey: key }), this.context(), this.repo.listThanks(key)]);
    const by = new Map<string, HelpEvent[]>();
    for (const e of events) if (!e.redacted) (by.get(e.helperId) ?? by.set(e.helperId, []).get(e.helperId)!).push(e);
    const people = new Map(ctx.people.map((p) => [p.accountId, p]));
    const quoted = new Set(events.flatMap((e) => [e.helperId, e.helpedId, ...e.receipt.quotes.map((q) => q.authorId)]));
    const names = Object.fromEntries([...quoted].map((id) => [id, people.get(id)?.displayName ?? 'Someone']));
    return {
      issueKey: key,
      sample,
      names,
      helpers: [...by.entries()]
        .map(([id, es]) => ({
          person: people.get(id) ?? { accountId: id, displayName: 'Someone' },
          events: es,
          thankedByMe: thanks.some((t) => t.helperId === id && t.thankerId === this.deps.viewer.accountId),
          thanksCount: thanks.filter((t) => t.helperId === id).length,
        }))
        .sort((a, b) => a.person.displayName.localeCompare(b.person.displayName)),
    };
  }

  async previewThanks(issueKey: string, helperId: string, note?: string): Promise<{ preview: string }> {
    const { helpers } = await this.issueHelpers(issueKey);
    const h = helpers.find((x) => x.person.accountId === helperId);
    if (!h) throw new UserError('No help from this person was found on this issue.', 'not-found');
    const { thanksFooter } = await this.repo.getSettings();
    return { preview: buildThankYou({ helper: h.person, events: h.events, note, footer: thanksFooter }).preview };
  }

  /** Posts the kudos comment. The UI and the Rovo action both confirm with the user first. */
  async thank(issueKey: string, helperId: string, note?: string): Promise<{ posted: boolean; simulated: boolean; preview: string; commentUrl?: string }> {
    if (helperId === this.deps.viewer.accountId) throw new UserError("You can't thank yourself, but nice try.");
    const settings = await this.repo.getSettings();
    const data = await this.issueHelpers(issueKey);
    const h = data.helpers.find((x) => x.person.accountId === helperId);
    if (!h) throw new UserError('No help from this person was found on this issue.', 'not-found');
    const cleanNote = note?.replace(/\{\{|\}\}/g, '').slice(0, 280);
    const ty = buildThankYou({ helper: h.person, events: h.events, note: cleanNote, footer: settings.thanksFooter });
    let commentUrl: string | undefined;
    const simulated = settings.sampleMode;
    if (!simulated && settings.thanksAsComment) {
      const r = await this.deps.writer.postIssueComment(data.issueKey, ty.adf);
      commentUrl = r.url;
    }
    await this.repo.recordThanks({ sourceKey: data.issueKey, helperId, thankerId: this.deps.viewer.accountId, createdAt: this.now().toISOString(), commentUrl });
    return { posted: !simulated && settings.thanksAsComment, simulated, preview: ty.preview, commentUrl };
  }

  async balance(windowKey: unknown): Promise<TeamBalance[]> {
    const settings = await this.repo.getSettings();
    if (!this.canSeeBalance(settings)) throw new UserError('The team balance view is limited to Jira admins on this site.', 'forbidden');
    const o = await this.overview(windowKey);
    const events = await this.visibleEvents({ from: o.window.from, to: o.window.to });
    return teamBalance(o, events, { concentration: settings.concentrationThreshold, minEvents: 3 });
  }

  /** Anyone involved (helper or helped) can say "this wasn't help"; it disappears everywhere. */
  async markNotHelp(eventId: string): Promise<{ ok: true }> {
    const e = await this.repo.getEvent(eventId);
    if (!e) throw new UserError('Event not found', 'not-found');
    const me = this.deps.viewer.accountId;
    const sample = await this.sampleMode();
    if (!sample && e.helperId !== me && e.helpedId !== me && !this.deps.viewer.isAdmin) throw new UserError('Only the people involved can change this.', 'forbidden');
    await this.repo.setEventStatus(eventId, 'not-help');
    return { ok: true };
  }

  async goToHelpers(topic: string, windowKey: unknown = 'quarter'): Promise<ReturnType<typeof goToHelpers>> {
    const w = makeWindow(asWindow(windowKey), this.now());
    const [events, ctx] = await Promise.all([this.visibleEvents({ from: w.from, to: w.to }), this.context()]);
    return goToHelpers(events, ctx.people, topic || '', 3);
  }

  // ───── privacy (any user) ─────
  async myPrivacy(): Promise<{ optedOut: boolean }> {
    return { optedOut: (await this.repo.getOptOuts()).has(this.deps.viewer.accountId) };
  }
  async setOptOut(optedOut: boolean): Promise<{ optedOut: boolean }> {
    await this.repo.setOptOut(this.deps.viewer.accountId, !!optedOut);
    return { optedOut: !!optedOut };
  }

  // ───── admin ─────
  private requireAdmin(): void {
    if (!this.deps.viewer.isAdmin) throw new UserError('Only Jira admins can change Unsung settings.', 'forbidden');
  }
  async getSettings(): Promise<AppSettings> {
    this.requireAdmin();
    return this.repo.getSettings();
  }
  async saveSettings(input: Partial<AppSettings>): Promise<AppSettings> {
    this.requireAdmin();
    const next = sanitizeSettings(input, await this.repo.getSettings());
    await this.repo.saveSettings(next);
    return next;
  }

  /** Loads the labelled sample dataset (through the real engine) and switches sample mode on. */
  async loadSample(): Promise<{ events: number }> {
    if (!this.deps.viewer.isAdmin && (await this.repo.listEvents({ sample: false })).length > 0) {
      throw new UserError('Only Jira admins can switch to sample data once real data exists.', 'forbidden');
    }
    const s = scanSample(this.now(), [...(await this.repo.getOptOuts())]);
    await this.repo.clearSample();
    const bySource = new Map<string, HelpEvent[]>();
    for (const e of s.events) (bySource.get(`${e.sourceType}|${e.sourceId}`) ?? bySource.set(`${e.sourceType}|${e.sourceId}`, []).get(`${e.sourceType}|${e.sourceId}`)!).push(e);
    for (const [k, es] of bySource) {
      const [type, id] = k.split('|') as ['jira' | 'confluence', string];
      await this.repo.replaceEventsForSource(type, id, es, true);
    }
    await this.repo.upsertPeople(s.people);
    await this.repo.setTeams(s.teams, 'sample');
    await this.repo.upsertTickets(s.tickets, true);
    const settings = await this.repo.getSettings();
    await this.repo.saveSettings({ ...settings, sampleMode: true });
    return { events: s.events.length };
  }

  async clearSample(): Promise<{ ok: true }> {
    this.requireAdmin();
    await this.repo.clearSample();
    const settings = await this.repo.getSettings();
    await this.repo.saveSettings({ ...settings, sampleMode: false });
    return { ok: true };
  }

  /** Admin: where people's teams come from, and what to do when the graph has none. */
  async teamStatus(): Promise<TeamStatus> {
    this.requireAdmin();
    const [settings, last, sources] = await Promise.all([this.repo.getSettings(), this.repo.getKv<TeamRefresh>(TEAMS_KV), this.repo.getTeamSources()]);
    const live = Object.entries(sources).filter(([id]) => !isDemoId(id) && !SAMPLE_IDS.has(id));
    return {
      fromGraph: live.filter(([, s]) => s === 'graph').length,
      fromProjects: live.filter(([, s]) => s === 'projects').length,
      method: settings.twgTeamsQueryKey ? 'persisted-query' : 'curated',
      last,
    };
  }

  async scanStatus(): Promise<ScanStatus> {
    return this.repo.getScanStatus();
  }

  // ───── demo seed (admin, explicit confirm) ─────
  async seedStatus(): Promise<SeedView> {
    this.requireAdmin();
    return { state: (await this.repo.getKv<SeedState>(SEED_KEY)) ?? newSeedState(), plan: describeSeed(), available: !!this.deps.jiraAsUser };
  }

  /**
   * Creates (or continues creating) the labelled demo project as the admin. Each call runs for a
   * bounded time; the UI calls again while state.status is 'running'. Requires confirm === true.
   */
  async seedDemo(input: { confirm?: unknown; projectKey?: unknown }): Promise<SeedView> {
    this.requireAdmin();
    if (input.confirm !== true) throw new UserError('Confirm first: seeding creates real Jira issues and comments on this site.', 'needs-confirm');
    const client = this.deps.jiraAsUser;
    if (!client) throw new UserError('Seeding needs Jira access as you, which isn’t available here.', 'not-configured');
    const projectKey = typeof input.projectKey === 'string' && /^[A-Za-z][A-Za-z0-9_]{1,9}$/.test(input.projectKey.trim()) ? input.projectKey.trim() : undefined;
    let state = (await this.repo.getKv<SeedState>(SEED_KEY)) ?? newSeedState();
    if (state.status === 'done') return { state, plan: describeSeed(), available: true };
    if (state.status === 'error' && state.errorCode === 'needs-project' && state.cursor === 0 && !projectKey) {
      throw new UserError(state.message ?? 'Pick an existing project to seed.', 'needs-project');
    }
    state = await runSeed(client, state, { projectKey, budgetMs: this.deps.seedBudgetMs ?? 8000, nowIso: () => this.now().toISOString() });
    await this.repo.setKv(SEED_KEY, state);
    if (state.status === 'done') await this.afterSeed(state);
    return { state, plan: describeSeed(), available: true };
  }

  private async afterSeed(state: SeedState): Promise<void> {
    const at = this.now().toISOString();
    await this.repo.upsertPeople(DEMO_CAST.map((a) => demoPerson(a, at)));
    await this.repo.setTeams(DEMO_TEAMS, 'demo');
    const settings = await this.repo.getSettings();
    if (settings.sampleMode) {
      // The seed exists to show live detection: leave sample mode so the result is what you see.
      await this.repo.clearSample();
      await this.repo.saveSettings({ ...settings, sampleMode: false });
    }
    await this.deps.onSeeded?.(Object.values(state.refs));
  }

  async removeDemo(input: { confirm?: unknown }): Promise<{ removed: string; failed: string[]; events: number }> {
    this.requireAdmin();
    if (input.confirm !== true) throw new UserError('Confirm first: this deletes the demo issues from Jira.', 'needs-confirm');
    const state = await this.repo.getKv<SeedState>(SEED_KEY);
    let removed = 'nothing';
    let failed: string[] = [];
    if (state && this.deps.jiraAsUser) ({ removed, failed } = await removeSeed(this.deps.jiraAsUser, state));
    const { events } = await this.repo.deleteDemoData();
    await this.repo.setKv(SEED_KEY, failed.length && state ? { ...state, status: 'error', message: `Couldn’t delete ${failed.join(', ')}` } : null);
    return { removed, failed, events };
  }
}
