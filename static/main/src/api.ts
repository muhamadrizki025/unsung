import { invoke } from '@forge/bridge';
import type { HelpEvent, Overview, PersonSummary, SelfReviewDraft, TeamBalance, Person } from '../../../src/engine';
import type { Bootstrap, SeedView, TeamStatus } from '../../../src/core/service';
import type { AppSettings } from '../../../src/core/settings';
import type { ScanStatus, TeamRefresh } from '../../../src/core/repo';

export type { HelpEvent, Overview, PersonSummary, SelfReviewDraft, TeamBalance, Person, Bootstrap, AppSettings, ScanStatus, SeedView, TeamStatus, TeamRefresh };
export type WindowKey = 'sprint' | 'month' | 'quarter';

export interface PersonDetail {
  summary?: PersonSummary;
  given: HelpEvent[];
  received: HelpEvent[];
}
export interface MeDetail extends PersonDetail {
  accountId: string;
  draft: SelfReviewDraft;
}
export interface IssueHelpers {
  issueKey: string;
  sample: boolean;
  helpers: { person: Person; events: HelpEvent[]; thankedByMe: boolean; thanksCount: number }[];
  names: Record<string, string>;
}

export class ApiError extends Error {
  constructor(message: string, public code?: string) {
    super(message);
  }
}

async function call<T>(name: string, payload: Record<string, unknown> = {}): Promise<T> {
  const r = (await invoke(name, payload)) as { ok: true; data: T } | { ok: false; error: string; code?: string };
  if (!r || typeof r !== 'object') throw new ApiError('No response from Unsung');
  if (!r.ok) throw new ApiError(r.error, r.code);
  return r.data;
}

export const api = {
  bootstrap: () => call<Bootstrap>('bootstrap'),
  overview: (window: WindowKey) => call<Overview>('overview', { window }),
  person: (accountId: string, window: WindowKey) => call<PersonDetail>('person', { accountId, window }),
  me: (window: WindowKey, as?: string) => call<MeDetail>('me', { window, as }),
  saveSelfReview: (window: WindowKey, as?: string) => call<{ url?: string; simulated: boolean; title: string }>('saveSelfReview', { window, as }),
  issueHelpers: (issueKey?: string) => call<IssueHelpers>('issueHelpers', { issueKey }),
  previewThanks: (issueKey: string, helperId: string, note?: string) => call<{ preview: string }>('previewThanks', { issueKey, helperId, note }),
  thank: (issueKey: string, helperId: string, note?: string) => call<{ posted: boolean; simulated: boolean; preview: string; commentUrl?: string }>('thank', { issueKey, helperId, note }),
  balance: (window: WindowKey) => call<TeamBalance[]>('balance', { window }),
  markNotHelp: (eventId: string) => call<{ ok: true }>('markNotHelp', { eventId }),
  myPrivacy: () => call<{ optedOut: boolean }>('myPrivacy'),
  setOptOut: (optedOut: boolean) => call<{ optedOut: boolean }>('setOptOut', { optedOut }),
  getSettings: () => call<AppSettings>('getSettings'),
  saveSettings: (settings: Partial<AppSettings>) => call<AppSettings>('saveSettings', { settings }),
  loadSample: () => call<{ events: number }>('loadSample'),
  clearSample: () => call<{ ok: true }>('clearSample'),
  startScan: () => call<ScanStatus>('startScan'),
  scanStatus: () => call<ScanStatus>('scanStatus'),
  refreshTeams: () => call<TeamRefresh>('refreshTeams'),
  refreshTeamsIfStale: () => call<{ refreshed: boolean }>('refreshTeamsIfStale'),
  teamStatus: () => call<TeamStatus>('teamStatus'),
  dismissWelcome: () => call<{ onboarded: true }>('dismissWelcome'),
  seedStatus: () => call<SeedView>('seedStatus'),
  seedDemo: (projectKey?: string) => call<SeedView>('seedDemo', { confirm: true, projectKey }),
  removeDemo: () => call<{ removed: string; failed: string[]; events: number }>('removeDemo', { confirm: true }),
};
